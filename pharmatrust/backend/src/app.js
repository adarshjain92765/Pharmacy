'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./config/db');

const authRoutes = require('./routes/auth.routes');
const medicineRoutes = require('./routes/medicine.routes');
const alertRoutes = require('./routes/alert.routes');
const qrRoutes = require('./routes/qr.routes');
const aiRoutes = require('./routes/ai.routes');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.set('io', io);

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/qr', qrRoutes);
app.use('/api/ai', aiRoutes);

app.get('/health', (req, res) => res.json({
  status: 'PharmaTrust API running',
  blockchain: process.env.FABRIC_ENABLED === 'true' ? 'enabled' : 'disabled (demo mode)'
}));

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('join-org', (orgId) => socket.join(orgId));
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`PharmaTrust backend running on port ${PORT}`);
    console.log(`Blockchain mode: ${process.env.FABRIC_ENABLED === 'true' ? 'ENABLED' : 'DISABLED (demo)'}`);
  });

  // Only start cron + expiry checker if Fabric is enabled
  if (process.env.FABRIC_ENABLED === 'true') {
    const cron = require('node-cron');
    const { runExpiryCheck } = require('./services/expiryChecker.service');

    cron.schedule('0 8 * * *', () => runExpiryCheck(io));
    runExpiryCheck(io);
    console.log('Expiry checker cron started');
  }
});
