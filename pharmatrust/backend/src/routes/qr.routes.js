'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/qr.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

router.post('/generate', ctrl.generateQR);
router.post('/scan', ctrl.scanQR);

module.exports = router;
