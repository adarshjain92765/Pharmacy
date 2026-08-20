'use strict';

const router = require('express').Router();
const { analyzeComposition } = require('../controllers/ai.controller');
const { protect } = require('../middleware/auth.middleware');

router.post('/analyze-composition', protect, analyzeComposition);

module.exports = router;
