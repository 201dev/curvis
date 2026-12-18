// Synthetic images used exclusively by the demonstration seed.
export const demoPhotoFixtures = [
  { suffix: '01-ACTIVE', reference: { url: '/demo/foto-ayam-kecap.webp', sha: '92ecb361f9ec4e56647b77901e23b8ba9fcf3a58877b2c0a96f11e5e5bbd8c54' }, bank: '/demo/bank-ayam.webp', actual: null, deviation: null },
  { suffix: '02-SMALL13K', reference: { url: '/demo/foto-telur.webp', sha: '5cd26f394c90ddc137e289f8c9a7c5e2dc5113b1ad4133614bb229dcc66fa157' }, bank: '/demo/bank-telur.webp', actual: { url: '/demo/saji-telur.webp', sha: '09a42504e51747413c5fdeb1b6ec0a6e83b22c975ed7850890cc2c81ae8ee760' }, deviation: null },
  { suffix: '03-PCIDEMO', reference: { url: '/demo/foto-ikan.webp', sha: '6a400b8feca953eb91c1e4d4eec73a2850835480f590158ac2cfda18294eb145' }, bank: '/demo/bank-ikan.webp', actual: { url: '/demo/saji-ikan.webp', sha: '2bc8ccd6f359c93339c352aba280506b1079bd8a68e2584edc69f5096efc5db0' }, deviation: { url: '/demo/saji-ikan-deviasi.webp', sha: 'ff111f942b0b8e9f089ccd41cb6d29e034e9da7e66084f250a143d0db12a69f8' } },
  { suffix: '04-RESOLVED', reference: { url: '/demo/foto-semur.webp', sha: '0e6cbdb1adbca604dbd16e1f7a1e91bcc41aafd8c8721a51f861c39791176f3c' }, bank: '/demo/bank-semur.webp', actual: { url: '/demo/saji-semur.webp', sha: 'ab8f981da504d30287061403e005f795eec7d5f825667649b901113a8baa8376' }, deviation: null },
] as const
