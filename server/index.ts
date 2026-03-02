import express from 'express';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const app = express();
const port = process.env.SERVER_PORT || 3001;

// Supabase configuration
const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!; // Powerful key for server side
const supabase = createClient(supabaseUrl, supabaseServiceKey);

app.use(express.json());

// 1. Sync device status
app.post('/api/sync-device', async (req, res) => {
    const { ble_mac, dev_eui, dev_addr, name } = req.body;

    // Upsert by ble_mac primarily
    const { data, error } = await supabase
        .from('devices')
        .upsert(
            { ble_mac, dev_eui, dev_addr, name, last_seen: new Date() },
            { onConflict: 'ble_mac' }
        )
        .select();

    if (error) {
        // If ble_mac conflict fails or other error, try updating by dev_eui if provided
        if (dev_eui) {
            const { data: data2, error: error2 } = await supabase
                .from('devices')
                .upsert(
                    { ble_mac, dev_eui, dev_addr, name, last_seen: new Date() },
                    { onConflict: 'dev_eui' }
                )
                .select();
            if (error2) return res.status(500).json({ error: error2.message });
            return res.json(data2[0]);
        }
        return res.status(500).json({ error: error.message });
    }
    res.json(data[0]);
});

// 2. Configuration sync
app.post('/api/config', async (req, res) => {
    const { ble_mac, configs } = req.body; // configs as [{key, value}, ...]

    // Perform bulk upsert for configurations
    const { error } = await supabase
        .from('configurations')
        .upsert(
            configs.map((c: any) => ({ ...c, ble_mac })),
            { onConflict: 'ble_mac,key' }
        );

    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true });
});

app.get('/api/config/:bleMac', async (req, res) => {
    const { data, error } = await supabase
        .from('configurations')
        .select('*')
        .eq('ble_mac', req.params.bleMac);

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

app.listen(port, () => {
    console.log(`Nordic Sensor Assistant Backend listening at http://localhost:${port}`);
});
