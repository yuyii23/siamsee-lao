export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  ssr: false,
  devtools: { enabled: false },
  modules: ['@nuxt/eslint'],
  css: ['~/assets/css/main.css'],
  typescript: { strict: true },
  app: {
    // เปลี่ยนเป็นชื่อ repo เมื่อ deploy ขึ้น GitHub Pages เช่น '/siamsee/'
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    buildAssetsDir: '/assets/',
    head: {
      title: 'ສ່ຽງຊີອອນລາຍ — ສັ່ນເລີຍ',
      htmlAttrs: { lang: 'lo' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' },
        { name: 'description', content: 'ສັ່ນມືຖື ຫຼື ເມົ້າ ເພື່ອຂໍເລກສ່ຽງຊີ' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Kanit:wght@400;500;700&family=Noto+Sans+Lao:wght@400;500;700&display=swap' },
      ],
    },
  },
})
