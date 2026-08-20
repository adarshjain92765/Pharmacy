'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/medicine.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

router.post('/register', ctrl.registerBatch);
router.post('/transfer', ctrl.transferBatch);
router.post('/confirm/:batchNumber', ctrl.confirmReceipt);
router.get('/my', ctrl.getMyBatches);
router.get('/:batchNumber', ctrl.getBatch);
router.get('/:batchNumber/history', ctrl.getBatchHistory);

module.exports = router;
