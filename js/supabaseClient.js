(function () {
    const cfg = window.APP_CONFIG;

    if (!cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
        console.error("Supabase config not loaded. Check js/config.js");
        return;
    }

    if (!window.supabase || !window.supabase.createClient) {
        console.error("Supabase library not loaded.");
        return;
    }

    window.sb = window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );

    console.log("Supabase client initialized.");
})();