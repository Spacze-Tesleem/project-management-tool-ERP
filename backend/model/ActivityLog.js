// backend/model/ActivityLog.js
const supabase = require('../config/supabase');

const ActivityLog = {
  // Insert a new log entry — never throws, so a logging failure never breaks a request
  async create({ userId, userEmail, userRole, action, entity, entityId, status = 'success', ipAddress, userAgent, metadata } = {}) {
    const { error } = await supabase.from('activity_logs').insert({
      user_id: userId ?? null,
      user_email: userEmail ?? null,
      user_role: userRole ?? null,
      action,
      entity: entity ?? null,
      entity_id: entityId ?? null,
      status,
      ip_address: ipAddress ?? null,
      user_agent: userAgent ?? null,
      metadata: metadata ?? null,
    });

    if (error) {
      // Log to console but don't propagate — logging must never break the main flow
      console.error('ActivityLog.create error:', error.message);
    }
  },

  // Paginated list for the admin logs page
  async list({ page = 1, limit = 20, action, status, userId, search } = {}) {
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('activity_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (action) query = query.eq('action', action);
    if (status) query = query.eq('status', status);
    if (userId) query = query.eq('user_id', userId);
    if (search) {
      query = query.or(`user_email.ilike.%${search}%,action.ilike.%${search}%,entity.ilike.%${search}%`);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    return {
      logs: data,
      pagination: {
        page,
        limit,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    };
  },
};

module.exports = ActivityLog;
