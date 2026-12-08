import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import preact from '@astrojs/preact';

const site = process.env.SITE_URL || 'https://example.github.io';
const base = process.env.BASE_PATH || '/js-tutorial';

export default defineConfig({
  site,
  base,
  integrations: [
    starlight({
      title: 'はじめての JavaScript',
      description: 'ブラウザの中で実際にコードを動かしながら、JavaScript の基本文法から DOM 操作・イベント処理・Canvas・ミニアプリ制作まで学べるインタラクティブチュートリアル。',
      defaultLocale: 'root',
      locales: {
        root: {
          label: '日本語',
          lang: 'ja',
        },
      },
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        {
          label: '基本文法を学ぼう',
          items: [
            { label: '1. はじめに・JavaScriptを動かそう', slug: 'lessons/01-intro' },
            { label: '2. 変数とデータ型', slug: 'lessons/02-variables' },
            { label: '3. 演算と条件分岐', slug: 'lessons/03-conditionals' },
            { label: '4. 繰り返し処理', slug: 'lessons/04-loops' },
            { label: '5. 関数', slug: 'lessons/05-functions' },
            { label: '6. 配列とオブジェクト', slug: 'lessons/06-arrays-objects' },
          ],
        },
        {
          label: 'ブラウザを動かそう（DOM・イベント・Canvas）',
          items: [
            { label: '7. DOM操作の基本', slug: 'lessons/07-dom-basics' },
            { label: '8. イベント処理', slug: 'lessons/08-events' },
            { label: '9. Canvasで図形と動きを描く', slug: 'lessons/09-canvas' },
            { label: '10. ミニアプリを作ろう', slug: 'lessons/10-mini-app' },
          ],
        },
      ],
    }),
    preact(),
  ],
});
