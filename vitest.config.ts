import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    // 下载源包 是待迁移的旧代码，有自己的测试形态（CJS/console 断言），不跑
    exclude: ['node_modules/**', '下载源包/**', 'frames/**', 'baseline/**'],
  },
});
