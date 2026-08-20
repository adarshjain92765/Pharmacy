'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/alert.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

router.post('/raise', ctrl.raiseAlert);
router.post('/resolve', ctrl.resolveAlert);
router.get('/', ctrl.getAllAlerts);

module.exports = router;
