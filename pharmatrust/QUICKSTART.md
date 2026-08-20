# PharmaTrust — 5 Minute Quick Start

Sabse fast way to run PharmaTrust locally.

---

## Step 1: Prerequisites Check Karo

Yeh installed hona chahiye:

1. **Node.js** (v18+)
   - Download: https://nodejs.org
   - Test: `node --version`

2. **Docker Desktop** (for MongoDB)
   - Download: https://www.docker.com/products/docker-desktop
   - Start Docker Desktop app

---

## Step 2: Install Everything

PowerShell kholo (pharmatrust folder mein):

```powershell
.\install.ps1
```

Yeh automatically:
- Backend dependencies install karega
- Frontend dependencies install karega
- Chaincode dependencies install karega
- MongoDB start karega (Docker mein)

---

## Step 3: Backend Start Karo

**Terminal 1** kholo:

```powershell
cd backend
npm run dev
```

Output dekhoge:
```
PharmaTrust backend running on port 5000
Blockchain mode: DISABLED (demo)
```

---

## Step 4: Frontend Start Karo

**Terminal 2** kholo:

```powershell
cd frontend
npm run dev
```

Output dekhoge:
```
▲ Next.js 14.x.x
- Local: http://localhost:3000
```

---

## Step 5: Test Karo

Browser mein jao: **http://localhost:3000**

### 5.1 Register Users

4 users banao (different organizations):

1. **Name:** John, **Email:** john@manu.com, **Org:** Manufacturer
2. **Name:** Sarah, **Email:** sarah@cf.com, **Org:** C&F Agent
3. **Name:** Mike, **Email:** mike@dist.com, **Org:** Distributor
4. **Name:** Lisa, **Email:** lisa@store.com, **Org:** Medical Store

### 5.2 Register Medicine (as Manufacturer)

Login as **john@manu.com** → **Medicines** → **Register Batch**

- **Batch:** BATCH001
- **Name:** Paracetamol 500mg
- **Composition:** Paracetamol 500mg, Starch 50mg
- **Mfg Date:** 2024-01-01
- **Expiry:** 2026-01-01
- **Quantity:** 1000

Click **🤖 AI Check** (optional — needs OpenAI key)  
Then **Register on Blockchain**

### 5.3 Generate QR Code

Medicines page → Click batch → **Generate QR**  
QR image download hoga (one-time use)

### 5.4 Transfer Medicine

Manufacturer → **Transfer** button → Medicine C&F Agent ko jayegi

Login as **sarah@cf.com** → Confirm receipt → Transfer to Distributor

Aur aage...

### 5.5 Raise Alert

Any user → **Alerts** → **Raise Alert**  
Select batch, problem type, severity  
→ Real-time alert sab ko jayega

---

## Troubleshooting

### Backend nahi start ho raha

```powershell
# MongoDB check karo
docker ps | findstr mongo

# Agar nahi chal raha:
docker run -d -p 27017:27017 --name pharma-mongo mongo:latest

# Backend restart
cd backend
npm run dev
```

### Frontend error

```powershell
# Dependencies phir se install
cd frontend
Remove-Item -Recurse -Force node_modules
npm install
npm run dev
```

### Port already in use

```powershell
# Port 3000 check
netstat -ano | findstr :3000

# Process kill (replace PID)
taskkill /F /PID <PID>
```

### Demo mode se blockchain mode enable

Backend `.env` file mein:
```
FABRIC_ENABLED=true
```

Phir [WINDOWS-SETUP.md](WINDOWS-SETUP.md) follow karo Fabric network ke liye.

---

## Features Test Karne Ke Liye

✅ **Register & Login** — Different orgs  
✅ **Medicine Registration** — Manufacturer only  
✅ **AI Composition Check** — Needs OpenAI key in .env  
✅ **QR Generate** — One-time use only  
✅ **QR Scan** — Use token to verify  
✅ **Transfer Medicine** — Supply chain flow  
✅ **Track Batch** — Full history  
✅ **Raise Alert** — Real-time broadcast  
✅ **Expiry Warning** — Auto-alert (30 days before)  

---

## Optional: Enable AI & Email

Backend `.env` edit karo:

```bash
# AI Composition Analysis
OPENAI_API_KEY=sk-your-key-here

# Email Alerts
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

Backend restart karo.

---

## Next Steps

1. ✅ **Local testing complete** — App working in demo mode
2. 📚 **Read docs** — [WINDOWS-SETUP.md](WINDOWS-SETUP.md) for blockchain setup
3. 🚀 **Production** — Deploy on cloud (AWS/Azure/GCP)

---

Agar koi problem hai, README.md aur WINDOWS-SETUP.md check karo.

**Happy coding! 🎉**
