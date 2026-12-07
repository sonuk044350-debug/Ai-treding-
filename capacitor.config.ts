interface CapacitorConfigMinimal {
  appId: string;
  appName: string;
  webDir: string;
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
  };
  server?: {
    url?: string;
    cleartext?: boolean;
  };
}

const config: CapacitorConfigMinimal = {
  appId: 'ai.tradex.command',
  appName: 'TRADEX AI',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#070B12',
  },
  server: {
    // Points APK WebView to the live TRADEX AI backend & Gemini services
    url: process.env.APP_URL || 'https://ais-pre-lxjcgqvm5jjxzjns6sp4fx-799261398635.asia-southeast1.run.app',
    cleartext: false,
  },
};

export default config;
