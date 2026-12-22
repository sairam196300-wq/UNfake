import { supabase } from '../lib/supabaseClient';

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function fetchProfiles() {
  const { data, error } = await supabase.from('profiles').select('*');
  if (error) throw error;
  return data;
}

export async function fetchProtectedAssets() {
  const { data, error } = await supabase.from('protected_assets').select('*');
  if (error) throw error;
  return data;
}

export async function addProtectedAsset(record) {
  const { data, error } = await supabase
    .from('protected_assets')
    .insert([record])
    .select()
    .single();
  if (error) throw error;
  return data;
}
