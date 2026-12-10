// Connection to the trackers' Supabase database.
// The publishable key is meant to be public: the data is protected by the sign-in rules in the database
// (each project can be read only by the people on its member list).
window.TRACKER_CONFIG = {
  siteName: "Project trackers",
  supabaseUrl: "https://yrvpqefhodorcjdttekb.supabase.co",
  supabaseAnonKey: "sb_publishable_v_QyJkOdWIjD8SGzCc_cRg_e6WWfBxV"
};
