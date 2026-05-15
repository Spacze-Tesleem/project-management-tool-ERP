// backend/controllers/authController.js
const jwt = require('jsonwebtoken');
const User = require('../model/User');
const ActivityLog = require('../model/ActivityLog');

// Helper to extract request metadata for logs
const requestMeta = (req) => ({
  ipAddress: req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress,
  userAgent: req.headers['user-agent'],
});

// Generate JWT tokens
const generateTokens = (userId) => {
  const token = jwt.sign(
    { userId },
    process.env.JWT_SECRET || 'your-secret-key',
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );

  const refreshToken = jwt.sign(
    { userId, type: 'refresh' },
    process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key',
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );

  return { token, refreshToken };
};

// Login
exports.login = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Email, password, and role are required',
      });
    }

    if (!['admin', 'staff'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role specified' });
    }

    const user = await User.findActiveUserByEmail(email);
    if (!user) {
      await ActivityLog.create({ action: 'LOGIN', entity: 'auth', status: 'failure', userEmail: email, metadata: { reason: 'user not found' }, ...requestMeta(req) });
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    if (user.role !== role) {
      await ActivityLog.create({ action: 'LOGIN', entity: 'auth', status: 'failure', userId: user.id, userEmail: user.email, userRole: user.role, metadata: { reason: 'role mismatch', requested: role }, ...requestMeta(req) });
      return res.status(401).json({
        success: false,
        message: `You don't have ${role} access`,
      });
    }

    const isPasswordValid = await User.comparePassword(password, user.password);
    if (!isPasswordValid) {
      await ActivityLog.create({ action: 'LOGIN', entity: 'auth', status: 'failure', userId: user.id, userEmail: user.email, userRole: user.role, metadata: { reason: 'wrong password' }, ...requestMeta(req) });
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const { token, refreshToken } = generateTokens(user.id);

    await User.addRefreshToken(user.id, refreshToken);
    await User.updateLastLogin(user.id);

    await ActivityLog.create({ action: 'LOGIN', entity: 'auth', status: 'success', userId: user.id, userEmail: user.email, userRole: user.role, ...requestMeta(req) });

    res.status(200).json({
      success: true,
      message: 'Login successful',
      user: User.sanitizeUser(user),
      token,
      refreshToken,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// Register
exports.register = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, password, and role are required',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long',
      });
    }

    if (!['admin', 'staff'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role specified' });
    }

    const existing = await User.findByEmail(email);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'User with this email already exists',
      });
    }

    const user = await User.create({ name, email, password, role });

    const { token, refreshToken } = generateTokens(user.id);
    await User.addRefreshToken(user.id, refreshToken);

    await ActivityLog.create({ action: 'REGISTER', entity: 'auth', status: 'success', userId: user.id, userEmail: user.email, userRole: user.role, ...requestMeta(req) });

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: User.sanitizeUser(user),
      token,
      refreshToken,
    });
  } catch (error) {
    console.error('Registration error:', error);

    // Supabase unique violation code
    if (error.code === '23505') {
      await ActivityLog.create({ action: 'REGISTER', entity: 'auth', status: 'failure', userEmail: email, metadata: { reason: 'email already exists' }, ...requestMeta(req) });
      return res.status(409).json({
        success: false,
        message: 'User with this email already exists',
      });
    }

    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// Refresh token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token is required' });
    }

    const decoded = jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key'
    );

    if (decoded.type !== 'refresh') {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const user = await User.findById(decoded.userId);
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const isValid = await User.hasValidRefreshToken(user.id, refreshToken);
    if (!isValid) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const { token, refreshToken: newRefreshToken } = generateTokens(user.id);

    await User.removeRefreshToken(user.id, refreshToken);
    await User.addRefreshToken(user.id, newRefreshToken);

    res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      token,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(401).json({ success: false, message: 'Invalid refresh token' });
  }
};

// Logout
exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const userId = req.user?.userId;

    if (refreshToken && userId) {
      await User.removeRefreshToken(userId, refreshToken);
    }

    const user = userId ? await User.findById(userId) : null;
    await ActivityLog.create({ action: 'LOGOUT', entity: 'auth', status: 'success', userId: userId ?? undefined, userEmail: user?.email, userRole: user?.role, ...requestMeta(req) });

    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// Get current user
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user || !user.is_active) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({ success: true, user: User.sanitizeUser(user) });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
