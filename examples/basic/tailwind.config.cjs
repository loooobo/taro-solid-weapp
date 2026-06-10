/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{ts,tsx}',
    '!./dist/**/*',
    '!./node_modules/**/*'
  ],
  corePlugins: {
    preflight: false
  }
}
