'use strict';

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  'https://mikgulxtucfleahnrbbq.supabase.co';

const SUPABASE_KEY =
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_KPjaEsjXwqL1rP5KNOLq7A_BhBtNyn_';

let client = null;

function getSupabaseClient() {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  return client;
}

module.exports = {
  getSupabaseClient,
};
