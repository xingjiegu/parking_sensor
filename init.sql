/**
 * Nordic Sensor Assistant - Database Initialization Script (v1.1.0)
 * Target Device: D2501 Parking Sensor
 * Protocol Ref: docs/ble_command.md v1.0.1
 */

-- 1. Helper Function for Auto-Timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 2. Devices Table (Asset Registry)
-- Tracks physical hardware units with identity and versioning.
CREATE TABLE IF NOT EXISTS devices (
    ble_mac TEXT PRIMARY KEY,           -- 12-char HEX (e.g. "AABBCCDDEEFF")
    dev_eui TEXT UNIQUE,                -- 16-char HEX LoRaWAN EUI
    dev_addr TEXT,                      -- 8-char HEX LoRaWAN Addr
    name TEXT,                          -- Custom Alias (e.g., "Parking_Sensor_01")
    fw_version TEXT,                    -- Firmware Version (e.g., "v1.0.1")
    hw_version TEXT,                    -- Hardware Revision (e.g., "RF54-A")
    status TEXT DEFAULT 'active',       -- status: active, maintenance, alert
    location_desc TEXT,                 -- Human readable location info
    created_at TIMESTAMPTZ DEFAULT now(),
    last_seen TIMESTAMPTZ DEFAULT now()
);

-- 3. Configurations Table (Digital Twin)
-- Mirror of all persistent NVS parameters from the device.
CREATE TABLE IF NOT EXISTS configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ble_mac TEXT REFERENCES devices(ble_mac) ON DELETE CASCADE,
    key TEXT NOT NULL,                  -- e.g., 'UPLOAD_CYCLE', 'APPKEY'
    value TEXT NOT NULL,                -- All values stored as text for flexibility
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(ble_mac, key)
);

-- KEY REFERENCE FOR configurations:
-- [LoRa] NWKSKEY, APPSKEY, APPKEY, APPEUI, LORAMODE, LORADEBUG
-- [Timing] UPLOAD_CYCLE, DETECT_INTERVAL
-- [Thresholds] MAG_THRESHOLD, BATTERY_THRESHOLD
-- [Radar/Algo] DETECT_MIN_DIST, DETECT_MAX_DIST, VARIANCE_THRESHOLD, RADAR_DETECT_TIME
-- [System] BLE_SWITCH

-- 4. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_configs_ble_mac ON configurations(ble_mac);
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_devices_dev_eui ON devices(dev_eui);

-- 5. Auto-Update Logic for configurations table
DROP TRIGGER IF EXISTS tr_update_configs_time ON configurations;
CREATE TRIGGER tr_update_configs_time
    BEFORE UPDATE ON configurations
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
