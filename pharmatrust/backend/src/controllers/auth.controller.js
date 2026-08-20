'use strict';

const jwt = require('jsonwebtoken');
const User = require('../models/user.model');

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, {
  expiresIn: process.env.JWT_EXPIRES_IN
});

exports.register = async (req, res) => {
  try {
    const { name, email, password, organization } = req.body;
    const user = await User.create({ name, email, password, organization });
    const token = signToken(user._id);
    res.status(201).json({ token, user: { id: user._id, name, email, organization } });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = signToken(user._id);
    res.json({ token, user: { id: user._id, name: user.name, email, organization: user.organization } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.me = async (req, res) => {
  res.json(req.user);
};
