import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { event, colors } from './src/config/event.ts';
import { themeCss } from './src/lib/theme.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Fills index.html from src/config/event.ts: tab title, phone browser colour and the colour variables. */
const eventConfig = {
  name: 'event-config',
  transformIndexHtml: (html: string) =>
    html
      .replace('__EVENT_NAME__', () => esc(event.name))
      .replace('__THEME_COLOR__', () => esc(colors.night))
      .replace('</title>', () => `</title>\n    <style>${themeCss()}</style>`),
};

export default defineConfig({ plugins: [react(), eventConfig] });
