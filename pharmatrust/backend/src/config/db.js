'use strict';

const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/pharmatrust';

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log('MongoDB connected:', uri);
  } catch (err) {
    console.warn('MongoDB not available — running without persistent storage');
    console.warn('Install MongoDB or run: docker run -d -p 27017:27017 mongo');
    // Don't exit — app still works with in-memory fabric service
  }
};

module.exports = connectDB;
