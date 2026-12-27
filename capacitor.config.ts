import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.oakley1911.personalaiphub',
  appName: 'Personal AI Hub',
  webDir: 'public',
  server: {
    url: 'https://personal-ai-hub-eosin.vercel.app/',
    cleartext: false
  }
};

export default config;
