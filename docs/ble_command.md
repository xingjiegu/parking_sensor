# BLE 通信规约

**版本**: 1.0.1  
**更新日期**: 2026-02-10  
**设备**: D2501 Parking Sensor

---

## 1. 服务架构

| 服务 | UUID | 功能 |
|------|------|------|
| **NUS** (Nordic UART Service) | `6E400001-B5A3-F393-E0A9-E50E24DCCA9E` | 命令收发；日志仅通过 **GET CURR_LOG** 拉取，不主动推送 |
| **Log Service** | `5833FF01-9B5B-4487-BD5D-6E87F2E1C94D` | 预留 (独立通道) |
| **SMP Service** | `8D53DC1D-1DB7-4CD3-868B-8A527460AA84` | **DFU 固件升级** (MCUmgr) |

---

## 2. 系统工作流程

```
启动 → 硬件初始化 → 外设检测 → 蓝牙广播模式(3分钟/或连接中)
                                    ↓
              ← 无响应且BLE_SWITCH=0 → 关闭BLE → 进入Deep Sleep ←┘
              ↓
  (事件) 地磁检测中断 / 定时巡测 / 低电压中断
              ↓
唤醒系统 → 雷达测距 → 状态变化?→ LoRaWAN上报(unconfirmed) → 自动进入Sleep
                        ↓
                  轮回上报时间到?→ LoRaWAN上报(confirmed) → 自动进入Sleep
```

> **BLE 生命周期**:
> - 启动后 BLE 广播 3 分钟，允许连接配置。
> - `BLE_SWITCH=0` 且无连接: 3 分钟后关闭 BLE，系统进入 Deep Sleep (仅地磁/低电压/定时巡测可唤醒)。
> - `BLE_SWITCH=1`: BLE 始终开启。
> - 有连接存在或 `BLE_SWITCH=1`: 断开后自动重启广播允许再连接。
> - BLE 连接最大时长 30 分钟，超时自动断开。
>
> **提示**: 在蓝牙配置模式下，可通过 **SMP Service** 进行 OTA 固件升级。系统升级后会自动重启并确认固件。

---

## 3. 命令格式

```
请求: COMMAND 或 COMMAND=VALUE
响应: OK: xxx 或 ERR: xxx
```

---

## 3. LoRaWAN 入网模式与参数配置

### 3.1 只读参数（NVS 保存，来源固定）

以下参数**仅支持 GET，不可 SET**；由设备在启动时从 BLE 电台或 LoRa 模块读取并写入 NVS。

| 参数 | 说明 | 来源 |
| :--- | :--- | :--- |
| **BLE_MAC** | BLE MAC 地址 (12 位十六进制) | 从 BLE 电台读取，BLE 使能后同步到 NVS |
| **DevAddr** | LoRa 设备短地址 (32-bit) | LoRa 初始化后通过 `AT+ID=DevAddr` 从模块读取并同步到 NVS |
| **DevEUI** | LoRa 设备 EUI (64-bit) | LoRa 初始化后通过 `AT+ID=DevEui` 从模块读取并同步到 NVS |

尝试 SET 上述参数时，设备返回 `ERR: xxx is read-only (from BLE radio / from LoRa module)`。

### 3.2 OTAA 模式 (推荐)
- **特点**: 安全性高，密钥动态生成，抗重放攻击。
- **启用**: `SET LORAMODE=1`，然后 `REBOOT`。

| 参数 | 说明 | 配置要求 | 来源/默认值 |
| :--- | :--- | :--- | :--- |
| **DevEUI** | 设备唯一标识 (64-bit) | **只读** | 来自 LoRa 模块 `AT+ID=DevEui`，保存于 NVS |
| **AppEUI** | 应用/Join标识 (64-bit) | **必须** | 默认为全0，需 `SET APPEUI` (需与服务器一致) |
| **AppKey** | 根密钥 (128-bit) | **必须** | 默认为全0，需 `SET APPKEY` (**必须与服务器一致**) |
| *DevAddr* | 设备短地址 | *无需配置* | 入网成功后由服务器动态分配 |
| *NwkSKey* | 网络会话密钥 | *无需配置* | 入网成功后动态协商生成 |
| *AppSKey* | 应用会话密钥 | *无需配置* | 入网成功后动态协商生成 |

### 3.3 ABP 模式 (开发调试)
- **特点**: 无需握手直接发包，启动快，但安全性较低。
- **启用**: `SET LORAMODE=0`，然后 `REBOOT`。

| 参数 | 说明 | 配置要求 | 来源/默认值 |
| :--- | :--- | :--- | :--- |
| **DevAddr** | 设备短地址 (32-bit) | **只读** | 来自 LoRa 模块 `AT+ID=DevAddr`，保存于 NVS |
| **NwkSKey** | 网络会话密钥 (128-bit) | **必须** | 默认为全0，需 `SET NWKSKEY` (需与服务器一致) |
| **AppSKey** | 应用会话密钥 (128-bit) | **必须** | 默认为全0，需 `SET APPSKEY` (需与服务器一致) |
| *DevEUI* | (作为索引) | *只读* | 来自 LoRa 模块，可作为服务器设备索引 |
| *AppKey* | (不使用) | *无需配置* | 忽略 |
| *AppEUI* | (不使用) | *无需配置* | 忽略 |

### 3.4 Key 下发时机

通过 BLE `SET NWKSKEY` / `SET APPSKEY` / `SET APPKEY` / `SET APPEUI` 修改的密钥会**自动保存至 NVS**。在主循环中 **LoRa 唤醒后**，若检测到配置已变更，会将当前密钥通过 AT 命令下发到 LoRa 模块（如 `AT+KEY=NWKSKEY,"..."`、`AT+KEY=APPSKEY,"..."`、`AT+KEY=APPKEY,"..."`、`AT+ID=AppEUI,"..."`），无需用户再次操作。

- **密钥在 BLE 侧可读**：`GET NWKSKEY` / `GET APPSKEY` / `GET APPKEY` 返回 NVS 中保存的值。
- **密钥在 LoRa 模组侧不可读**：模组上 NWKSKEY/APPSKEY/APPKEY 为只写，设备不会从 LoRa 读回密钥；密钥仅通过 BLE SET 写入 NVS，再在配置时下发到模组。

---

## 4. GET 命令

### 4.1 设备配置参数

| 命令 | 返回示例 | 说明 |
|------|----------|------|
| `GET CFG` | `BLE_MAC=...`、`DEVEUI=...` 等 | 查看所有配置参数（首行为 BLE_MAC） |
| `GET BLE_MAC` | `BLE_MAC=AABBCCDDEEFF` | BLE MAC (12 位十六进制，**只读**，来自 BLE 电台) |
| `GET DEVEUI` | `DEVEUI=00...` | LoRa 设备 EUI (16 字符 HEX，**只读**，来自 LoRa 模块 AT+ID=DevEui) |
| `GET DEVADDR` | `DEVADDR=12345678` | LoRa 设备地址 (**只读**，来自 LoRa 模块 AT+ID=DevAddr) |
| `GET NWKSKEY` | `NWKSKEY=0123...ABCD` | 网络会话密钥 (32 字符 HEX) |
| `GET APPSKEY` | `APPSKEY=0123...ABCD` | 应用会话密钥 (32字符HEX) |
| `GET APPKEY` | `APPKEY=0123...ABCD` | 应用密钥 (32字符HEX) |
| `GET APPEUI` | `APPEUI=0123...ABCD` | 应用EUI (16字符HEX) |
| `GET UPLOAD_CYCLE` | `UPLOAD_CYCLE=12` | 轮回上报周期 (小时), 无论状态如何定时上报(confirmed) |
| `GET DETECT_INTERVAL` | `DETECT_INTERVAL=30` | 巡测间隔 (分钟), 定时测量距离判断是否有车 |
| `GET MAG_THRESHOLD` | `MAG_THRESHOLD=40` | 磁场阈值 (mG, 20~1000) |
| `GET BATTERY_THRESHOLD` | `BATTERY_THRESHOLD=20` | 电池告警阈值 (百分比, 0~100) |
| `GET DETECT_MIN_DIST` | `DETECT_MIN_DIST=50` | 应用判定有车最小距离 (cm) |
| `GET DETECT_MAX_DIST` | `DETECT_MAX_DIST=100` | 应用判定有车最大距离 (cm) |
| `GET VARIANCE_THRESHOLD` | `VARIANCE_THRESHOLD=20` | 方差阈值 (cm) |
| `GET RADAR_DETECT_TIME` | `RADAR_DETECT_TIME=10` | 雷达单次探测时长 (秒, 5-60) |
| `GET LORAMODE` | `LORAMODE=0` | LoRa 通信模式 (0:ABP, 1:OTAA) |
| `GET LORADEBUG` | `LORADEBUG=0` | LoRa JSON 调试模式开关 |
| `GET BLE_SWITCH` | `BLE_SWITCH=1` | 蓝牙开关 (0/1) |
| `GET HHMM` | `HHMM=19:27:05` | 当前本地时间（时:分:秒）；由 `SET HHMM` 设置，不保存，重启后为 00:00:00 |

### 4.2 日志查询

| 命令 | 说明 |
|------|------|
| `GET CURR_LOG` | **拉取当前日志**：设备不主动推送日志，所有 log 仅入队 curr_log。远程发送本命令后，设备将队列中的内容按行推送（时间戳+级别+模块+消息+`\n`），无前缀/后缀。队列在设备启动时清空，最多 300 条，FIFO。 |

---

## 5. SET 命令

**只读参数（不可 SET）**：`BLE_MAC`、`DEVADDR`、`DEVEUI`。尝试 SET 时返回 `ERR: xxx is read-only (from BLE radio)` 或 `ERR: xxx is read-only (from LoRa module)`。

| 命令 | 参数格式 | 说明 |
|------|----------|------|
| ~~`SET BLE_MAC=...`~~ | — | **不可用**，只读 (来自 BLE 电台) |
| ~~`SET DEVADDR=xxxx`~~ | — | **不可用**，只读 (来自 LoRa 模块 AT+ID=DevAddr) |
| ~~`SET DEVEUI=xxxx`~~ | — | **不可用**，只读 (来自 LoRa 模块 AT+ID=DevEui) |
| `SET NWKSKEY=xxxx` | 32 字符 HEX（可含空格） | 网络会话密钥；主循环 LoRa 唤醒后会下发至模块 |
| `SET APPSKEY=xxxx` | 32 字符 HEX（可含空格） | 应用会话密钥；主循环 LoRa 唤醒后会下发至模块 |
| `SET APPKEY=xxxx` | 32 字符 HEX（可含空格） | 应用密钥 (OTAA)；主循环 LoRa 唤醒后会下发至模块 |
| `SET APPEUI=xxxx` | 16 字符 HEX（可含空格） | 应用 EUI；主循环 LoRa 唤醒后会下发至模块 |
| `SET UPLOAD_CYCLE=n` | 1-255 | 轮回上报周期 (小时), 到时间直接上报(confirmed) |
| `SET DETECT_INTERVAL=n` | 10-60 | 巡测间隔 (分钟), 定时探测车位状态 |
| `SET MAG_THRESHOLD=n` | 20-1000 | 磁场阈值 (mG) |
| `SET BATTERY_THRESHOLD=n` | 0-100 | 电池告警阈值 (百分比) |
| `SET DETECT_MIN_DIST=n` | cm值 | 应用判定有车最小距离 |
| `SET DETECT_MAX_DIST=n` | cm值 | 应用判定有车最大距离 |
| `SET VARIANCE_THRESHOLD=n` | 数值 | 方差阈值 (cm) |
| `SET RADAR_DETECT_TIME=n` | 5-60 | 雷达单次探测时长 (秒, 默认10) |
| `SET BLE_SWITCH=n` | 0或1 | 蓝牙开关 |
| `SET LORAMODE=n` | 0或1 | LoRa 通信模式 (0:ABP, 1:OTAA) |
| `SET LORADEBUG=n` | 0或1 | LoRa JSON 调试模式 |
| `SET HHMM=HH:MM` 或 `SET HHMM=HH:MM:SS` | 例: `19:27` 或 `19:27:30` | **设置本地设备时间**（时分秒）。不保存至 NVS，接收后立即生效；设备使用软件时钟，重启后恢复 00:00:00，需重新对时。 |

> **注意**: 除 `SET HHMM` 外，其余 `SET` 指令执行后会**自动保存**至 NVS；部分参数（如 LORAMODE）需执行 `REBOOT` 生效。

---

## 6. 控制命令

| 命令 | 说明 |
|------|------|
| `REBOOT` | 重启设备（重启后进入 main 时日志队列会被清空） |
| `START` | 触发单次停车检测上报 |

---

## 6. LoRa 透传命令

将AT命令直接发送到LoRa模块，结果通过Log Service输出。

### 6.1 格式
```
LORA <AT命令>
```

### 6.2 示例

| 输入 | NUS响应 | Log输出 |
|------|---------|----------|
| `LORA AT` | `OK: AT cmd sent` | `[LoRa] OK` |
| `LORA AT+VER` | `OK: AT cmd sent` | `[LoRa] +VER: 1.0.0` |
| `LORA AT+ID=DevAddr` | `OK: AT cmd sent` | `[LoRa] +ID: DevAddr, xx:xx:xx:xx` |
| `LORA AT+ID=DevEui` | `OK: AT cmd sent` | `[LoRa] +ID: DevEui, xx:xx:...` |
| `LORA AT+DR=0` | `OK: AT cmd sent` | `[LoRa] +DR: DR0` |
| `LORA AT+ADR=ON` | `OK: AT cmd sent` | `[LoRa] +ADR: ON` |
| `LORA AT+CH` | `OK: AT cmd sent` | `[LoRa] +CH: ...` |

---

## 7. 日志系统

- **类型**: 环形队列 (Ring Buffer)
- **容量**: **300 条** × 128 字节/条（满后覆盖最老条目，FIFO）
- **清空时机**: **设备启动时**在 `main()` 入口清空 curr_log，因此 GET CURR_LOG 仅包含本次启动后的日志；BLE 连接/断开不会清空。
- **行为**:
  - 每条日志**仅按行写入 curr_log，不主动发送**。远程通过 **GET CURR_LOG** 触发后，设备再将队列内容逐行推送。
  - FIFO 模式，满后覆盖最老条目。GET CURR_LOG 读取后出列。
- **GET CURR_LOG**：远程发送后，设备将 curr_log 中已有条目逐行推送（每行格式：时间戳 + 级别 + 模块 + 消息 + `\n`），无前缀/后缀。

---

## 8. LoRa JSON 调试

开启 `LORADEBUG=1` 后，每发送一个二进制 LoRa 包，系统会解析并自动补发一个针对低速率优化的 JSON 明文包。

- **JSON 格式**: `{'id':'XXXX','park':0,'bat':3300,'rdr':0,'mag':0}`
- **字段说明**:
  - `id`: 设备短地址 (Alias)
  - `park`: 0-空闲, 1-占用 (地磁+雷达融合结果)
  - `bat`: 电池电压 (mV)
  - `rdr`: 雷达健康 (0-OK, 1-ERR)
  - `mag`: 地磁健康 (0-OK, 1-ERR)
- **空值处理**: 若传感器读取失败，JSON 对应字段显示为 `'-'`。

---

## 9. 使用示例

```bash
# 1. 连接设备 (使用nRF Connect App)

# 2. 查询当前配置
GET CFG        # 查看所有参数
GET DEVADDR    # 查询特定参数

# 3. 修改配置 (自动保存至 NVS)
SET UPLOAD_CYCLE=12
SET LORAMODE=1   # 切换到 OTAA 模式

# 4. 设置本地时间（不保存，重启后清零）
SET HHMM=19:27       # 或 SET HHMM=19:27:30
GET HHMM             # 查询当前本地时间
```

---

- PC 发送: `PROTO:` + `LEN` + 二进制包 (Header: `0x99 0x99`)
- 设备上报: `PROTO:` + `LEN` + 二进制包 (Header: `0x80 0x80`)
- 日志: 设备**不主动推送**，仅入队 curr_log；远程通过 **GET CURR_LOG** 拉取时，设备再逐行推送队列内容（时间戳+级别+模块+消息+`\n`）
- 命令状态: `OK:` 或 `ERR:` + 文本描述 (以 `\r\n` 结尾)

---

## 11. LoRaWAN Sensor Protocol 

为了支持更高效率的数据传输和配置监测，系统引入了二级前缀标识。所有通过 BLE NUS 传输的二进制规约报文使用以下帧格式：

```
PROTO: (6字节 ASCII) + LEN (1字节) + 二进制数据 (LEN 字节)
```

> **设计说明**: NUS 通道同时承载日志文本、命令响应和二进制协议数据。LEN 字节使 PC 端可以在字节流中精确定位二进制数据的边界，避免与文本数据混淆。

### 11.1 下行数据包格式 (PC -> Device)

**BLE 帧格式**: `PROTO:` + `LEN` + 二进制数据  
**二进制起始**: `0x99 0x99`

| 偏移 | 字段 | 长度 | 说明 |
|------|------|------|------|
| 0-5 | Prefix | 6 | **`PROTO:`** (ASCII) |
| 6 | LEN | 1 | 后续二进制数据的总长度 |
| 7-8 | Header | 2 | `0x99 0x99` |
| 9 | Device Type | 1 | `0x25` (D2501) |
| 10-13 | Target Addr | 4 | 设备短地址 |
| 14 | Command ID | 1 | 见下表 |
| 15 | Flag | 1 | `0x01`: 期待回复, `0x00`: 无需回复 |
| 16-17 | Reserved | 2 | `0x00 0x00` |
| 18 | Payload Size | 1 | 载荷长度 |
| 19-N | Payload | Var | 数据内容 |
| N+1 | Tail | 1 | `0xFE` |
| N+2 | Checksum | 1 | 累加和校验 (从 Header 到 Tail 的所有字节求和取低8位) |

#### 命令 ID 列表 (Downlink):
- `0x10`: 重启设备 (Payload Size: 1, Value: 0)
- `0x11`: 配置上报周期 (Payload Size: 1, 单位: 小时)
- `0x12`: 配置电池阈值 (Payload Size: 1, 单位: ×100mV, 如 33=3300mV)
- `0x13`: 配置检测间隔 (Payload Size: 1, 单位: 分钟)
- `0x14`: 配置地磁阈值 (Payload Size: 2, 格式: MSB LSB)
- `0x15`: 配置调试模式 (Payload Size: 1, 0:关, 1:开)
- `0x16`: 配置蓝牙开关 (Payload Size: 1, 0:关, 1:开)

---

### 11.2 上行数据包格式 (Device -> PC)

**BLE 帧格式**: `PROTO:` + `LEN` + 二进制数据  
**二进制起始**: `0x80 0x80`

| 偏移 | 字段 | 长度 | 说明 |
|------|------|------|------|
| 0-5 | Prefix | 6 | **`PROTO:`** (ASCII) |
| 6 | LEN | 1 | 后续二进制数据的总长度 |
| 7-8 | Header | 2 | `0x80 0x80` |
| 14 | Command ID | 1 | 上报类型 |
| 18 | Payload Size | 1 | 载荷长度 |
| 19-N | Payload | Var | 原始传感器数据或执行结果 |

> **提示**: PC 端“Protocol Testing”面板会自动拦截 `80 80` 起始的消息，并在 “Uplink Monitor” 列表中实时解码显示。

#### 上行 Command 0x03（ACK）Payload 规约

当 Command ID = **0x03**（ACK 回复）时，Payload 固定 10 字节，格式如下：

| 字段 | 长度 (字节) | 单位/编码 | 说明 |
|------|-------------|-----------|------|
| FW | 2 | — | 固件版本：Major, Minor |
| Upload Time | 1 | 小时 | 轮回上报周期 |
| Cycle Detect Time | 1 | 分钟 | 巡测间隔 |
| Reserved | 1 | — | 0x00 |
| Mag Threshold | 2 | 1 mGauss，小端 | 地磁阈值；例：0x003C 表示 60 mGauss |
| Battery Threshold | 1 | %，十六进制 | 电池告警阈值；例：0x14 表示 20% |
| Reserved | 1 | — | 0x00 |
| Sensor mode | 1 | — | 0x00 正常，0x01 BLE 模式 |

### 11.3 BLE/LoRa 协议桥接机制

系统自动在 LoRa 和 BLE 之间桥接二进制协议数据：

**上行镜像 (Uplink Mirror)**:
- 当设备通过 LoRa 发送协议数据时，若 BLE 已连接，系统会**同时**通过 NUS 发送相同数据（带 `PROTO:` 前缀）。
- PC 端可通过 BLE 实时监听所有上行报文，无需依赖 LoRaWAN 网关。
- BLE 镜像为 best-effort，不影响 LoRa 发送结果。

**下行转发 (Downlink Forward)**:
- PC 端可通过 BLE NUS 发送 `PROTO:` + 二进制下行包（Header: `0x99 0x99`）。
- 设备收到后自动剥离 `PROTO:` 前缀，将二进制数据转发至与 LoRa 共用的下行处理器。
- 下行命令处理逻辑与 LoRaWAN 下行完全一致（参数配置、重启、ACK 回复等）。

**ACK 回复路由**:
- LoRa 下行 → ACK 通过 LoRa 发送 + BLE 镜像（如已连接）。
- BLE 下行 → ACK **仅**通过 BLE 返回，不发送 LoRa（避免无网关时超时阻塞）。

> **注意**: BLE 下行使用内部端口号 `0xFF` 标识来源，不会触发 LoRa Port 0 的系统唤醒逻辑。

---

## 10. 响应列表

| 响应 | 说明 |
|------|------|
| `ERR: Unknown command` | 命令不存在 |
| `OK: xxx updated` | 设置成功（已自动保存至 NVS） |
| `ERR: BLE_MAC is read-only (from BLE radio)` | BLE_MAC 仅可 GET，不可 SET |
| `ERR: DEVADDR is read-only (from LoRa module)` | DEVADDR 仅可 GET，不可 SET |
| `ERR: DEVEUI is read-only (from LoRa module)` | DEVEUI 仅可 GET，不可 SET |
