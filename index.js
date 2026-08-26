require("dotenv").config();
const express = require("express");
const app = express();
const PORT = process.env.PORT || 3000;

const { TuyaContext } = require("@tuya/tuya-connector-nodejs");

// พิมพ์ค่าดูใน Log ว่าอันไหนเป็น undefined
console.log("--- DEBUG ENV ---");
console.log("BASE_URL:", process.env.TUYA_BASE_URL);
console.log("CLIENT_ID:", process.env.TUYA_CLIENT_ID);
console.log(
  "CLIENT_SECRET:",
  process.env.TUYA_CLIENT_SECRET ? "Loaded (Hidden)" : "MISSING!",
);
console.log("DEVICE_ID:", process.env.TUYA_DEVICE_ID);
console.log("-----------------");

// ตั้งค่าเชื่อมต่อ Tuya Cloud (อ่านค่าจริงจากไฟล์ .env ที่ไม่ถูก commit ขึ้น git)
const tuya = new TuyaContext({
  baseUrl: process.env.TUYA_BASE_URL,
  accessKey: process.env.TUYA_CLIENT_ID, // บางเวอร์ชันใช้ accessKey แทน clientId
  secretKey: process.env.TUYA_CLIENT_SECRET, // บางเวอร์ชันใช้ secretKey แทน clientSecret
});

const DEVICE_ID = process.env.TUYA_DEVICE_ID;
let turnOffTimer = null;
let lastState = null; // เก็บสถานะล่าสุดเพื่อเทียบว่าเปลี่ยนหรือยัง

// ฟังก์ชันเช็คสถานะสวิตช์จาก Cloud ทุกๆ 3 วินาที
async function checkDeviceStatus() {
  try {
    const result = await tuya.request({
      method: "GET",
      path: `/v1.0/iot-03/devices/${DEVICE_ID}/status`,
    });

    if (result.success && result.result) {
      // หาค่าสถานะของ dps code 'switch_1' หรือรหัสปุ่มสวิตช์
      const switchStatus = result.result.find(
        (item) =>
          item.code === "switch_1" ||
          item.code === "switch_2" ||
          item.code.includes("switch"),
      );

      if (switchStatus) {
        const isOpen = switchStatus.value;

        // ถ้าสถานะเปลี่ยนเป็น "เปิด"
        if (isOpen === true && lastState !== true) {
          console.log("💡 ไฟถูกเปิดผ่าน Cloud! เริ่มนับถอยหลัง 1 ชั่วโมง...");
          if (turnOffTimer) clearTimeout(turnOffTimer);

          turnOffTimer = setTimeout(
            async () => {
              console.log("⏰ ครบ 1 ชั่วโมง สั่งปิดไฟผ่าน Cloud!");
              await turnOffDevice();
            },
            60 * 60 * 1000,
          ); // 1 ชั่วโมง

          // ถ้าสถานะเปลี่ยนเป็น "ปิด"
        } else if (isOpen === false && lastState !== false) {
          console.log("🌑 ไฟถูกปิด! ยกเลิกการนับเวลาทั้งหมด");
          if (turnOffTimer) {
            clearTimeout(turnOffTimer);
            turnOffTimer = null;
          }
        }

        lastState = isOpen;
      }
    }
  } catch (error) {
    console.log("⚠️ ดึงสถานะไม่สำเร็จ:", error.message);
  }
}

// ฟังก์ชันสั่งปิดไฟ
async function turnOffDevice() {
  try {
    await tuya.request({
      method: "POST",
      path: `/v1.0/iot-03/devices/${DEVICE_ID}/commands`,
      body: {
        commands: [
          {
            code: "switch_1", // ตรวจสอบชื่อ code สวิตช์จริงจากข้อมูลอุปกรณ์อีกที
            value: false,
          },
        ],
      },
    });
    console.log("✅ ส่งคำสั่งปิดไฟสำเร็จเรียบร้อย");
  } catch (error) {
    console.log("❌ สั่งปิดไฟล้มเหลว:", error.message);
  }
}

// วนลูปเช็คสถานะทุกๆ 3 วินาที
console.log("🚀 เริ่มต้นระบบ Tuya Cloud Background Worker...");
setInterval(checkDeviceStatus, 3000);

// สร้างหน้าเว็บจำลองเพื่อให้ Render มองเห็นว่า Web Service รันอยู่จริง พร้อมระบบบันทึกเวลาโดน Ping
app.get("/", (req, res) => {
  const currentTime = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
  console.log(`🏓 มีการ Ping เข้ามาที่เว็บเมื่อเวลา: ${currentTime}`);

  res.send(`Tuya Bot is running perfectly! Last pinged at: ${currentTime}`);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`🌐 Web Server is running on port ${PORT}`);
});
