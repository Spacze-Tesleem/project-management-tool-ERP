// backend/model/User.js
const bcrypt = require('bcryptjs');
const supabase = require('../config/supabase');

// Strip sensitive fields before returning user data to clients
function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safe } = user;
  return safe;
}

const User = {
  // Find an active user by email (case-insensitive)
  async findActiveUserByEmail(email) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .ilike('email', email.trim())
      .eq('is_active', true)
      .single();

    if (error || !data) return null;
    return data;
  },

  // Find a user by id
  async findById(id) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) return null;
    return data;
  },

  // Find a user by email — any active status (case-insensitive)
  async findByEmail(email) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .ilike('email', email.trim())
      .single();

    if (error || !data) return null;
    return data;
  },

  // Create a new user — hashes password before insert
  async create({ name, email, password, role }) {
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const { data, error } = await supabase
      .from('users')
      .insert({
        name,
        email: email.trim().toLowerCase(),
        password: hashedPassword,
        role,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data;
  },

  // Compare a plain-text password against the stored hash
  async comparePassword(plainPassword, hashedPassword) {
    return bcrypt.compare(plainPassword, hashedPassword);
  },

  // Update last_login timestamp
  async updateLastLogin(id) {
    const { error } = await supabase
      .from('users')
      .update({ last_login: new Date().toISOString() })
      .eq('id', id);

    if (error) throw error;
  },

  // Add a refresh token (keeps max 5 per user, removes expired ones)
  async addRefreshToken(userId, token) {
    // Delete expired tokens for this user first
    await supabase
      .from('refresh_tokens')
      .delete()
      .eq('user_id', userId)
      .lt('expires_at', new Date().toISOString());

    // Count remaining tokens
    const { count } = await supabase
      .from('refresh_tokens')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);

    // If at limit, remove the oldest
    if (count >= 5) {
      const { data: oldest } = await supabase
        .from('refresh_tokens')
        .select('id')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .limit(count - 4);

      if (oldest?.length) {
        const ids = oldest.map((r) => r.id);
        await supabase.from('refresh_tokens').delete().in('id', ids);
      }
    }

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await supabase
      .from('refresh_tokens')
      .insert({ user_id: userId, token, expires_at: expiresAt });

    if (error) throw error;
  },

  // Remove a specific refresh token
  async removeRefreshToken(userId, token) {
    const { error } = await supabase
      .from('refresh_tokens')
      .delete()
      .eq('user_id', userId)
      .eq('token', token);

    if (error) throw error;
  },

  // Check whether a refresh token exists and is not expired
  async hasValidRefreshToken(userId, token) {
    const { data, error } = await supabase
      .from('refresh_tokens')
      .select('id')
      .eq('user_id', userId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .single();

    return !error && !!data;
  },

  sanitizeUser,
};

module.exports = User;
