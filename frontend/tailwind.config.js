/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          0: '#f4f0e6', 1: '#fbf8f1', 2: '#efe9dc',
          3: '#e2dac8', 4: '#d3c8b2', 5: '#c3b79f',
        },
        ink: {
          0: '#16140f', 1: '#2b2820', 2: '#4a4537',
          3: '#665f4f', 4: '#6b6453', 5: '#b9af9a',
        },
        accent: {
          DEFAULT: '#bc4128', deep: '#8f2f1b', soft: '#f4ded5',
        },
        moss: { DEFAULT: '#3f6349', soft: '#e2e9df' },
        ochre: { DEFAULT: '#8a6114', soft: '#f2e7cf' },
        indigo: { DEFAULT: '#4b5478', soft: '#e4e4ee' },
        slate: { DEFAULT: '#5d6c66', soft: '#e5eae5' },
      },
      fontFamily: {
        sans: ['"Noto Sans SC"', '-apple-system', 'BlinkMacSystemFont',
               '"Segoe UI"', '"PingFang SC"', '"Microsoft YaHei"', 'sans-serif'],
        display: ['"Source Han Serif SC"', '"Songti SC"', '"STSong"',
                  '"SimSun"', 'Georgia', 'serif'],
        mono: ['"SFMono-Regular"', 'Menlo', 'Consolas', '"Liberation Mono"',
               '"Courier New"', 'monospace'],
      },
      fontSize: {
        micro: ['11px', { lineHeight: '1.5' }],
        meta: ['12px', { lineHeight: '1.55' }],
        aux: ['13.5px', { lineHeight: '1.7' }],
        body: ['15.5px', { lineHeight: '1.7' }],
        'body-lg': ['16.5px', { lineHeight: '1.85' }],
        card: ['18px', { lineHeight: '1.45' }],
        lg: ['20px', { lineHeight: '1.4' }],
        section: ['26px', { lineHeight: '1.3' }],
        page: ['34px', { lineHeight: '1.25' }],
        display: ['58px', { lineHeight: '1.14' }],
      },
      spacing: {
        18: '4.5rem',
        22: '5.5rem',
      },
      borderRadius: {
        xs: '2px',
        sm: '3px',
        md: '4px',
        lg: '6px',
      },
      transitionTimingFunction: {
        soft: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      boxShadow: {
        xs: '0 1px 0 rgba(255,255,255,0.75) inset',
        sm: '0 1px 2px rgba(25,23,18,0.05), 0 1px 0 rgba(255,255,255,0.8) inset',
        plate: '0 18px 44px -38px rgba(25,23,18,0.75)',
        lift: '0 12px 30px -24px rgba(25,23,18,0.6)',
        panel: '0 30px 80px -50px rgba(25,23,18,0.8)',
      },
    },
  },
  plugins: [],
}
