import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const ALLOWED_ROLES = [
  'owner',
  'admin',
  'reception',
  'therapist',
  'nurse',
  'secretary',
] as const;

type StaffRole = (typeof ALLOWED_ROLES)[number];

interface CreateStaffRequest {
  email?: unknown;
  password?: unknown;
  full_name?: unknown;
  role?: unknown;
  phone?: unknown;
}

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isValidRole(value: string): value is StaffRole {
  return (ALLOWED_ROLES as readonly string[]).includes(value);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' },
      405,
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { code: 'SERVER_MISCONFIGURED', message: 'Missing server configuration' },
      500,
    );
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse(
      { code: 'UNAUTHORIZED', message: 'Missing or invalid authorization token' },
      401,
    );
  }

  const accessToken = authHeader.slice('Bearer '.length).trim();
  if (!accessToken) {
    return jsonResponse(
      { code: 'UNAUTHORIZED', message: 'Empty authorization token' },
      401,
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // 1. Verify caller's JWT
  const {
    data: { user: callerUser },
    error: callerAuthError,
  } = await supabaseAdmin.auth.getUser(accessToken);

  if (callerAuthError || !callerUser) {
    return jsonResponse(
      { code: 'UNAUTHORIZED', message: 'Invalid or expired session token' },
      401,
    );
  }

  // 2. Confirm caller's profile is active and has role owner or admin
  const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
    .from('profiles')
    .select('role, is_active')
    .eq('id', callerUser.id)
    .single();

  if (callerProfileError || !callerProfile) {
    return jsonResponse(
      { code: 'FORBIDDEN', message: 'Caller profile not found' },
      403,
    );
  }

  if (
    !callerProfile.is_active ||
    (callerProfile.role !== 'owner' && callerProfile.role !== 'admin')
  ) {
    return jsonResponse(
      { code: 'FORBIDDEN', message: 'Only active owner or admin can create staff accounts' },
      403,
    );
  }

  // 3. Parse and validate request body
  let payload: CreateStaffRequest;
  try {
    payload = (await req.json()) as CreateStaffRequest;
  } catch {
    return jsonResponse(
      { code: 'INVALID_JSON', message: 'Request body must be valid JSON' },
      400,
    );
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  const fullName = typeof payload.full_name === 'string' ? payload.full_name.trim() : '';
  const roleInput = typeof payload.role === 'string' ? payload.role.trim() : '';
  const phone =
    typeof payload.phone === 'string' && payload.phone.trim().length > 0
      ? payload.phone.trim()
      : null;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(
      { code: 'INVALID_EMAIL', message: 'Valid email address is required' },
      400,
    );
  }

  if (password.length < 8) {
    return jsonResponse(
      { code: 'WEAK_PASSWORD', message: 'Password must be at least 8 characters' },
      400,
    );
  }

  if (fullName.length < 2) {
    return jsonResponse(
      { code: 'INVALID_FULL_NAME', message: 'Full name is required' },
      400,
    );
  }

  if (!isValidRole(roleInput)) {
    return jsonResponse(
      { code: 'INVALID_ROLE', message: 'Invalid staff role' },
      400,
    );
  }

  // Admin cannot create an owner account
  if (callerProfile.role === 'admin' && roleInput === 'owner') {
    return jsonResponse(
      { code: 'FORBIDDEN_ROLE', message: 'Admins cannot assign the owner role' },
      403,
    );
  }

  // 4. Create Auth user with email_confirm: true (role in server-only app_metadata)
  const { data: createdAuth, error: createUserError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: {
        role: roleInput,
      },
      user_metadata: {
        full_name: fullName,
        phone,
      },
    });

  if (createUserError || !createdAuth.user) {
    const rawMsg = createUserError?.message ?? 'Failed to create auth user';
    const isDuplicate =
      rawMsg.toLowerCase().includes('already') ||
      rawMsg.toLowerCase().includes('registered') ||
      rawMsg.toLowerCase().includes('exists');

    return jsonResponse(
      {
        code: isDuplicate ? 'EMAIL_ALREADY_EXISTS' : 'CREATE_USER_FAILED',
        message: rawMsg,
      },
      isDuplicate ? 409 : 400,
    );
  }

  // 5. Ensure profile row is inserted/synced with the chosen role and fields
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .upsert(
      {
        id: createdAuth.user.id,
        full_name: fullName,
        role: roleInput,
        phone,
        is_active: true,
      },
      { onConflict: 'id' },
    )
    .select('id, full_name, role, phone, is_active, created_at')
    .single();

  if (profileError || !profile) {
    // Roll back auth user to avoid orphan accounts
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id);
    return jsonResponse(
      {
        code: 'PROFILE_INSERT_FAILED',
        message: profileError?.message ?? 'Failed to create staff profile',
      },
      500,
    );
  }

  return jsonResponse({ profile }, 201);
});
