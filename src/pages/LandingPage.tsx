import { Link } from 'react-router-dom'

export function LandingPage() {
  return (
    <main className="overflow-x-clip bg-white">
      {/* Section 1: Hero (Figma landing-desktop 2 & landing-mobile 1) */}
      <section className="mx-auto max-w-[1140px] px-5 pt-8 pb-16 sm:px-8 sm:pt-12 lg:pt-14 lg:pb-24">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-6">
          <div className="text-center lg:col-span-5 lg:text-left">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-[#ebf6ff] px-3.5 py-1.5 text-[13px] font-bold text-[#2e6fb6] lg:hidden">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#16a36d]" />
              <span>Pengawasan Pangan MBG</span>
            </div>

            <h1 className="text-[38px] font-bold leading-[1.12] tracking-[-0.025em] text-[#152942] sm:text-[46px] lg:text-[54px] lg:leading-[1.15]">
              Tahan sebelum
              <br />
              dimakan.
            </h1>

            <p className="mx-auto mt-5 max-w-[360px] text-[16px] leading-[1.58] text-[#64748b] sm:text-[18px] lg:mx-0 lg:max-w-[380px]">
              Kawal batas aman 4 jam dan transparansi porsi MBG dari dapur hingga sekolah.
            </p>

            <div className="mt-8 flex flex-col items-stretch justify-center gap-3.5 sm:flex-row sm:items-center lg:justify-start lg:gap-4">
              <Link
                to="/transparansi"
                className="btn-tactile-primary h-[52px] px-7 text-[16px] sm:min-w-[218px]"
              >
                Buka Papan Publik
              </Link>
              <Link
                to="/masuk"
                className="btn-tactile-secondary h-[52px] px-6 text-[16px] sm:min-w-[160px]"
              >
                Masuk Portal
              </Link>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-7 lg:justify-end">
            <img
              src="/illustrations/hero-spy-ompreng.svg"
              width={721}
              height={444}
              alt="Maskot Vico menginspeksi tumpukan ompreng MBG menggunakan kaca pembesar"
              className="block h-auto w-full max-w-[520px] lg:max-w-[660px] xl:-mr-16 xl:max-w-[721px]"
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      {/* Section 2–5: 4-Pillar Zig-Zag Journey with Dashed S-Curve Connectors */}
      <div className="mx-auto max-w-[1060px] px-5 pb-12 sm:px-8 lg:pb-20">
        {/* Pillar 1: SLHS & Locked Cooking Window */}
        <section
          aria-labelledby="pillar-slhs-title"
          className="grid items-center gap-8 py-10 lg:grid-cols-12 lg:gap-10 lg:py-8"
        >
          <div className="flex justify-center lg:col-span-6 lg:justify-center">
            <div className="relative aspect-[289/292] w-[256px] sm:w-[289px]">
              <img
                src="/illustrations/feature-1-backdrop.svg"
                width={289}
                height={292}
                alt=""
                aria-hidden="true"
                className="block h-full w-full"
                loading="lazy"
              />
              <img
                src="/illustrations/feature-1-vico-lock.svg"
                width={224}
                height={244}
                alt="Vico membawa gembok emas sebagai pengunci jam selesai masak dan sertifikat SLHS"
                className="absolute left-[10%] top-[12.6%] block h-auto w-[77.5%]"
                loading="lazy"
              />
            </div>
          </div>

          <div className="text-center lg:col-span-6 lg:text-left">
            <h2
              id="pillar-slhs-title"
              className="text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-[#152942] sm:text-[34px] lg:text-[38px]"
            >
              Jam masak terkunci.
            </h2>
            <p className="mx-auto mt-3.5 max-w-[420px] text-[16px] leading-[1.58] text-[#64748b] sm:text-[17px] lg:mx-0">
              Hanya dapur ber-SLHS valid yang bisa menerbitkan QR. Hitung mundur 4 jam berjalan
              otomatis.
            </p>
          </div>
        </section>

        {/* Connector 1 -> 2 (Figma x=526..842, center -36px from 720) */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative -mt-4 -mb-14 hidden select-none lg:flex lg:justify-center"
        >
          <img
            src="/illustrations/connector-1.svg"
            width={335}
            height={285}
            alt=""
            className="block h-auto w-[316px] -translate-x-9"
            loading="lazy"
          />
        </div>

        {/* Pillar 2: 15-Second School SajiCheck & PCI */}
        <section
          aria-labelledby="pillar-sajicheck-title"
          className="grid items-center gap-8 py-10 lg:grid-cols-12 lg:gap-10 lg:py-8"
        >
          <div className="order-2 text-center lg:order-1 lg:col-span-5 lg:text-left">
            <h2
              id="pillar-sajicheck-title"
              className="text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-[#152942] sm:text-[34px] lg:text-[38px]"
            >
              Cek 15 detik di sekolah.
            </h2>
            <p className="mx-auto mt-3.5 max-w-[390px] text-[16px] leading-[1.58] text-[#64748b] sm:text-[17px] lg:mx-0">
              Inspeksi aroma, tekstur, dan kesesuaian 5 komponen porsi sebelum bel makan berbunyi.
            </p>
          </div>

          <div className="order-1 flex justify-center lg:order-2 lg:col-span-7 lg:justify-end">
            <img
              src="/illustrations/feature-2-sajicheck.svg"
              width={476}
              height={290}
              alt="Kartu pemeriksaan SajiCheck 15 detik, skor porsi PCI 92 persen, dan nampan 5 komponen gizi bersama Vico"
              className="block h-auto w-full max-w-[420px] lg:max-w-[476px]"
              loading="lazy"
            />
          </div>
        </section>

        {/* Connector 2 -> 3 (Figma x=397..823, center -110px from 720) */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative -my-3 hidden select-none lg:flex lg:justify-center"
        >
          <img
            src="/illustrations/connector-2.svg"
            width={432}
            height={156}
            alt=""
            className="block h-auto w-[426px] -translate-x-[104px]"
            loading="lazy"
          />
        </div>

        {/* Pillar 3: Cross-School Hold <2 Seconds */}
        <section
          aria-labelledby="pillar-hold-title"
          className="grid items-center gap-8 py-10 lg:grid-cols-12 lg:gap-10 lg:py-8"
        >
          <div className="flex justify-center lg:col-span-6 lg:justify-start">
            <img
              src="/illustrations/feature-3-hold.svg"
              width={451}
              height={285}
              alt="Diagram penundaan serentak kurang dari 2 detik ke tiga sekolah penerima bersama Vico"
              className="block h-auto w-full max-w-[410px] lg:max-w-[451px]"
              loading="lazy"
            />
          </div>

          <div className="text-center lg:col-span-6 lg:text-left">
            <h2
              id="pillar-hold-title"
              className="text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-[#152942] sm:text-[34px] lg:text-[38px]"
            >
              Tahan serentak &lt;2 detik.
            </h2>
            <p className="mx-auto mt-3.5 max-w-[420px] text-[16px] leading-[1.58] text-[#64748b] sm:text-[17px] lg:mx-0">
              Saat kuorum sekolah melapor anomali, peringatan tunda menyala bersamaan sebelum
              dikonsumsi.
            </p>
          </div>
        </section>

        {/* Connector 3 -> 4 (Figma x=408..984, center -24px from 720) */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative -my-3 hidden select-none lg:flex lg:justify-center"
        >
          <img
            src="/illustrations/connector-3.svg"
            width={587}
            height={157}
            alt=""
            className="block h-auto w-[576px] -translate-x-6"
            loading="lazy"
          />
        </div>

        {/* Pillar 4: Zero-Login Public Transparency */}
        <section
          aria-labelledby="pillar-public-title"
          className="grid items-center gap-8 py-10 lg:grid-cols-12 lg:gap-10 lg:py-8"
        >
          <div className="order-2 text-center lg:order-1 lg:col-span-6 lg:text-left">
            <h2
              id="pillar-public-title"
              className="text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-[#152942] sm:text-[34px] lg:text-[38px]"
            >
              Terbuka tanpa login.
            </h2>
            <p className="mx-auto mt-3.5 max-w-[425px] text-[16px] leading-[1.58] text-[#64748b] sm:text-[17px] lg:mx-0">
              Orang tua bisa membandingkan menu acuan dengan porsi riil di peta Semarang, tanpa
              data anak.
            </p>
          </div>

          <div className="order-1 flex justify-center lg:order-2 lg:col-span-6 lg:justify-end">
            <img
              src="/illustrations/feature-4-public.svg"
              width={430}
              height={289}
              alt="Kartu transparansi publik peta Semarang dan perbandingan Janji vs Saji bersama Vico"
              className="block h-auto w-full max-w-[390px] lg:max-w-[430px]"
              loading="lazy"
            />
          </div>
        </section>
      </div>

      {/* Section 6: Closing CTA Sky Gradient */}
      <section className="bg-[linear-gradient(180deg,#FFFFFF_0%,#F4FAFF_55%,#E7F4FE_100%)] px-5 pt-16 pb-10 text-center sm:px-8 sm:pt-20 sm:pb-12">
        <div className="mx-auto max-w-[540px]">
          <h2 className="text-[32px] font-bold leading-[1.2] tracking-[-0.02em] text-[#152942] sm:text-[38px] lg:text-[42px]">
            Siap kawal MBG?
          </h2>
          <p className="mx-auto mt-3.5 max-w-[390px] text-[15px] leading-[1.58] text-[#64748b] sm:text-[16px]">
            Pantau dapur SPPG dan porsi sekolah di Semarang, terbuka untuk semua tanpa perlu akun.
          </p>
          <div className="mt-8 flex justify-center">
            <Link
              to="/transparansi"
              className="btn-tactile-primary h-[50px] px-7 text-[15px] sm:min-w-[244px]"
            >
              Buka Papan Transparansi
            </Link>
          </div>
        </div>
      </section>

      {/* Section 7: Full-Bleed Semarang Scenic Band (meets Landing Footer wave edge) */}
      <div className="w-full overflow-hidden bg-[#e7f4fe]">
        <img
          src="/illustrations/semarang-scenic-band.svg"
          width={1440}
          height={360}
          alt="Pemandangan pesisir Kota Semarang dengan Tugu Muda, sekolah, dapur SPPG, mercusuar, dan Vico berselancar"
          className="block h-[202px] w-full object-cover object-center sm:h-auto"
          loading="lazy"
        />
      </div>
    </main>
  )
}
