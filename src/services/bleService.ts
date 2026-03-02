/**
 * BLE Service for managing Nordic NUS interaction
 * SPEC: docs/ble_command.md
 */

export const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_TX_CHARACTERISTIC_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // Write
export const NUS_RX_CHARACTERISTIC_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // Notify

export interface BleDeviceState {
    id: string;
    name: string;
    mac?: string;
    connected: boolean;
}

export type OnLogCallback = (log: string, source: 'host' | 'device') => void;
export type OnProtocolCallback = (data: Uint8Array) => void;

class BleService {
    private device: BluetoothDevice | null = null;
    private server: BluetoothRemoteGATTServer | null = null;
    private txChar: BluetoothRemoteGATTCharacteristic | null = null;
    private rxChar: BluetoothRemoteGATTCharacteristic | null = null;

    public onLog: OnLogCallback | null = null;
    public onProtocol: OnProtocolCallback | null = null;

    async requestDevice(): Promise<BluetoothDevice | null> {
        if (!navigator.bluetooth) {
            const msg = 'Web Bluetooth is not supported in this browser or environment (requires HTTPS/localhost).';
            alert(msg);
            this.onLog?.(msg, 'host');
            return null;
        }

        try {
            this.device = await navigator.bluetooth.requestDevice({
                filters: [{ namePrefix: 'Parking_Sensor_' }, { services: [NUS_SERVICE_UUID] }],
                optionalServices: [NUS_SERVICE_UUID]
            });
            return this.device;
        } catch (e: any) {
            console.error('BLE Request Device failed:', e);
            if (e.name !== 'NotFoundError') { // Don't alert if user just cancelled
                alert(`Bluetooth Request Error: ${e.message}`);
            }
            return null;
        }
    }

    async connect(): Promise<boolean> {
        if (!this.device) return false;

        try {
            this.server = await this.device.gatt?.connect() || null;
            if (!this.server) return false;

            const service = await this.server.getPrimaryService(NUS_SERVICE_UUID);
            this.txChar = await service.getCharacteristic(NUS_TX_CHARACTERISTIC_UUID);
            this.rxChar = await service.getCharacteristic(NUS_RX_CHARACTERISTIC_UUID);

            await this.rxChar.startNotifications();
            this.rxChar.addEventListener('characteristicvaluechanged', (event: any) => {
                const value = event.target.value as DataView;
                const decoder = new TextDecoder();
                const str = decoder.decode(value);

                // Handle Protocol Bridge (PROTO:LEN+Binary)
                if (str.startsWith('PROTO:')) {
                    const len = value.getUint8(6);
                    const binary = new Uint8Array(value.buffer).slice(7, 7 + len);
                    this.onProtocol?.(binary);
                } else {
                    // Normal Logs
                    str.split('\n').filter(l => l.trim()).forEach(l => {
                        this.onLog?.(l, 'device');
                    });
                }
            });

            return true;
        } catch (e) {
            console.error('BLE Connect failed:', e);
            return false;
        }
    }

    async disconnect() {
        if (this.device?.gatt?.connected) {
            this.device.gatt.disconnect();
        }
    }

    async sendCommand(cmd: string): Promise<void> {
        if (!this.txChar) return;
        const encoder = new TextEncoder();
        const data = encoder.encode(cmd + '\r\n');
        await this.txChar.writeValue(data);
        this.onLog?.(cmd, 'host');
    }

    // Binary Command (Downlink Forward)
    async sendBinary(payload: Uint8Array): Promise<void> {
        if (!this.txChar) return;

        // Format: PROTO: (6 bytes) + LEN (1 byte) + Data
        const prefix = new TextEncoder().encode('PROTO:');
        const full = new Uint8Array(prefix.length + 1 + payload.length);
        full.set(prefix);
        full[prefix.length] = payload.length;
        full.set(payload, prefix.length + 1);

        await this.txChar.writeValue(full);
        this.onLog?.(`[BINARY PROTOCOL TX] LEN: ${payload.length}`, 'host');
    }
}

export const bleService = new BleService();
