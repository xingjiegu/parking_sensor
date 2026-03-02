/**
 * Nordic Sensor Assistant - Test Data Seed Script
 * Run this in the Supabase SQL Editor AFTER init.sql to populate your database with test records.
 */

-- 1. Insert Test Devices
INSERT INTO devices (ble_mac, dev_eui, dev_addr, name, fw_version, hw_version, status, location_desc)
VALUES 
('AA:BB:CC:DD:EE:01', '0011223344556601', '12345601', 'Parking_P1_North', 'v1.0.1', 'RF54-RevA', 'active', 'Zone A - Row 1'),
('AA:BB:CC:DD:EE:02', '0011223344556602', '12345602', 'Parking_P1_South', 'v1.0.2', 'RF54-RevB', 'active', 'Zone A - Row 2'),
('CC:DD:EE:FF:11:22', '00112233445566FF', 'ABCDEF01', 'Lab_Test_Sensor', 'v1.1.0-RC', 'RF54-Pro', 'testing', 'Nordic R&D Lab')
ON CONFLICT (ble_mac) DO UPDATE SET 
    last_seen = now(),
    name = EXCLUDED.name,
    fw_version = EXCLUDED.fw_version;

-- 2. Insert Test Configurations for Device 01 (OTAA Mode)
INSERT INTO configurations (ble_mac, key, value)
VALUES 
('AA:BB:CC:DD:EE:01', 'LORAMODE', '1'),
('AA:BB:CC:DD:EE:01', 'UPLOAD_CYCLE', '12'),
('AA:BB:CC:DD:EE:01', 'MAG_THRESHOLD', '50'),
('AA:BB:CC:DD:EE:01', 'RADAR_DETECT_TIME', '10'),
('AA:BB:CC:DD:EE:01', 'APPKEY', '11223344556677889900AABBCCDDEEFF'),
('AA:BB:CC:DD:EE:01', 'APPEUI', '70B3D57ED0000000')
ON CONFLICT (ble_mac, key) DO UPDATE SET 
    value = EXCLUDED.value,
    updated_at = now();

-- 3. Insert Test Configurations for Device 02 (ABP Mode)
INSERT INTO configurations (ble_mac, key, value)
VALUES 
('AA:BB:CC:DD:EE:02', 'LORAMODE', '0'),
('AA:BB:CC:DD:EE:02', 'UPLOAD_CYCLE', '24'),
('AA:BB:CC:DD:EE:02', 'DETECT_INTERVAL', '30'),
('AA:BB:CC:DD:EE:02', 'NWKSKEY', '000102030405060708090A0B0C0D0E0F'),
('AA:BB:CC:DD:EE:02', 'APPSKEY', 'F0E0D0C0B0A090807060504030201000'),
('AA:BB:CC:DD:EE:02', 'BLE_SWITCH', '1')
ON CONFLICT (ble_mac, key) DO UPDATE SET 
    value = EXCLUDED.value,
    updated_at = now();

-- 4. Insert Test Configurations for Lab Sensor
INSERT INTO configurations (ble_mac, key, value)
VALUES 
('CC:DD:EE:FF:11:22', 'LORADEBUG', '1'),
('CC:DD:EE:FF:11:22', 'DETECT_MIN_DIST', '50'),
('CC:DD:EE:FF:11:22', 'DETECT_MAX_DIST', '150'),
('CC:DD:EE:FF:11:22', 'VARIANCE_THRESHOLD', '15')
ON CONFLICT (ble_mac, key) DO UPDATE SET 
    value = EXCLUDED.value,
    updated_at = now();
