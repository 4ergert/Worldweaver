import { createCoDmDependencies } from './dependencies.ts';
import { handleCoDm } from './handler.ts';

const deps = createCoDmDependencies(() => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const openAiKey = Deno.env.get('OPENAI_API_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey || !openAiKey) {
    throw new Error('Required server configuration is missing');
  }
  return { supabaseUrl, anonKey, serviceKey, openAiKey };
});

Deno.serve((request) => handleCoDm(request, deps));
