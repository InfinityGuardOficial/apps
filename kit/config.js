/* Fill this after creating the Supabase and Paddle accounts (see GUIA-LOGIN-E-VENDAS.md).
   While enabled is false, every app works offline on the device, with no login and no payment. */
window.CLOUD_CONFIG = {
  enabled: true,
  mock: false,                            // true = simulated login/purchase for local testing only
  supabaseUrl: 'https://rqwkjjkuwexeycnghqyi.supabase.co',
  supabaseAnonKey: 'sb_publishable_d2p5nmQm2H7bF6-Ag7HMvA_VhTLshz-',   // publishable key: safe in the browser (RLS protects data)
  paddleEnvironment: 'sandbox',            // 'sandbox' for tests, 'production' to sell
  paddleClientToken: 'test_81c0abfe57a4a1c111117b9bb4c',   // client-side token (public), sandbox
  // Paddle price IDs (pri_...). 'all' = access to all 24 apps.
  // LIVE (use when switching to production): all = pri_01m937xr1s2y7yb7hgqkgtawm9, creator-income = pri_01m937zdbczztq7cbehactc7rd
  prices: {
    all: 'pri_01m8vhnr4wry1fh6wnmkb41h0x',   // sandbox: All Access $14.99/mo
    'strength-ledger': '', 'glow-ritual': '', 'dream-jar': '', 'calm-house': '', 'steady-mind': '', 'close-circle': '',
    'private-vault': '', 'fresh-start': '', 'rank-up': '', 'profit-pricer': '', 'compound-lens': '', 'daily-care': '',
    'just-one-thing': '', 'time-blocks': '', 'freedom-fund': '', 'kid-future-fund': '', 'okr-pulse': '', 'creator-income': 'pri_01m8vhqtkaw1zefn1h59hpyzm1',
    'proof-vault': '', 'trip-craft': '', 'private-list': '', 'rare-shelf': '', 'training-load': '', 'wind-down': ''
  },
  priceText: { app: '$4.99 / month', all: '$14.99 / month' },
  supportEmail: 'contato@infinityguard.com.br',
  brand: 'OneFix',
  siteUrl: 'https://infinityguardoficial.github.io/apps/'
};
