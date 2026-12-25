import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Globe,
  Info,
  Mail,
  MapPin,
  MousePointerClick,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { BRAND_ASSETS, DynamicIcon } from '../lib/icons';

const FAQS = [
  {
    q: 'Apa itu Dermaga Link?',
    a: 'Dermaga Link adalah portal digital terintegrasi milik Puskesmas Kepulauan Seribu Selatan yang menghimpun seluruh tautan aplikasi, sistem informasi kementerian, dokumen mutu, dan layanan internal dalam satu pintu akses.',
  },
  {
    q: 'Siapa saja yang dapat mengakses portal ini?',
    a: 'Seluruh pegawai dapat menjelajahi kategori dan membuka aplikasi aktif secara langsung. Untuk menyimpan Link Favorit pribadi dan menerima pengelolaan akun, silakan masuk menggunakan akun pegawai Anda.',
  },
  {
    q: 'Bagaimana cara menyimpan aplikasi ke Link Favorit?',
    a: 'Setelah masuk ke akun Anda, klik ikon bintang pada kartu aplikasi mana pun di halaman Beranda atau Detail Kategori. Aplikasi yang dipilih akan otomatis muncul di menu Link Favorit pribadi Anda.',
  },
  {
    q: 'Bagaimana jika ada tautan aplikasi yang berubah atau tidak aktif?',
    a: 'Administrator dapat memperbarui URL, mengganti kategori, atau menonaktifkan aplikasi kapan saja melalui Dashboard Admin tanpa perlu mengubah kode sumber.',
  },
  {
    q: 'Bagaimana cara menambahkan kategori layanan baru?',
    a: 'Pengguna dengan peran Admin atau Super Admin dapat membuka menu Manajemen Kategori, lalu memilih ikon, warna, urutan, dan status aktif. Kategori baru langsung tampil di Beranda dan menu navigasi.',
  },
];

export function GuideAboutPage({ initialTab = 'panduan' }: { initialTab?: 'panduan' | 'tentang' }) {
  const { settings, categories } = usePortal();
  const [tab, setTab] = useState<'panduan' | 'tentang'>(initialTab);
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <div className="space-y-6">
      {/* Header & Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            {tab === 'panduan' ? (
              <BookOpen className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            ) : (
              <Info className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            )}
            {tab === 'panduan' ? 'Panduan Penggunaan' : `Tentang ${settings.portal_name}`}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {tab === 'panduan'
              ? 'Langkah singkat untuk memanfaatkan portal secara optimal setiap hari.'
              : `Mengenal portal digital terintegrasi ${settings.institution_name}.`}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('panduan')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'panduan'
                ? 'bg-white dark:bg-[#0E5CAD] text-[#0B2344] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Panduan Penggunaan
          </button>
          <button
            type="button"
            onClick={() => setTab('tentang')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'tentang'
                ? 'bg-white dark:bg-[#0E5CAD] text-[#0B2344] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Tentang Dermaga Link
          </button>
        </div>
      </div>

      {tab === 'panduan' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            {/* 3-Step Flow */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  step: '01',
                  title: 'Akses Portal',
                  desc: `Buka ${settings.portal_name} melalui browser desktop maupun smartphone Anda.`,
                  icon: Globe,
                },
                {
                  step: '02',
                  title: 'Cari Kategori',
                  desc: 'Pilih kategori ADMEN, UKM, UKP, MUTU, DATIN atau gunakan kolom pencarian.',
                  icon: Search,
                },
                {
                  step: '03',
                  title: 'Pilih & Buka Link',
                  desc: 'Klik "Buka Aplikasi" untuk membuka tautan resmi pada tab baru secara cepat.',
                  icon: MousePointerClick,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-900/40 text-[#0E5CAD] dark:text-sky-300">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-mono font-semibold text-slate-400">
                        {item.step}
                      </span>
                    </div>
                    <h2 className="mt-4 text-base font-bold text-[#0B2344] dark:text-white">
                      {item.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </section>

            {/* FAQ Accordion */}
            <section className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 shadow-xs">
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white mb-4">
                Pertanyaan yang Sering Diajukan
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {FAQS.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={faq.q} className="py-3.5 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                        className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {faq.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Contact Card */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl bg-gradient-to-br from-[#062047] via-[#0B3C75] to-[#0E7490] p-6 text-white shadow-md">
              <ShieldCheck className="h-8 w-8 text-sky-300" />
              <h2 className="mt-3 text-lg font-bold">Butuh Bantuan?</h2>
              <p className="mt-1.5 text-xs text-sky-100/90 leading-relaxed">
                Jika Anda mengalami kendala akses aplikasi atau membutuhkan penambahan tautan layanan baru, hubungi tim administrator kami.
              </p>
              <div className="mt-5 space-y-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-sky-300 shrink-0" />
                  <span className="truncate">{settings.contact_email}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 text-sky-300 shrink-0" />
                  <span>{settings.contact_phone}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>{settings.institution_address}</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 overflow-hidden shadow-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 relative aspect-[16/9] lg:aspect-auto lg:min-h-[260px] bg-[#062047]">
                <img
                  src={BRAND_ASSETS.puskesmasFuturistic}
                  alt={settings.institution_name}
                  className="h-full w-full object-cover object-center"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-center">
                <div className="flex items-center gap-3 mb-4">
                  <img
                    src={BRAND_ASSETS.logoMark}
                    alt="Logo Dermaga Link"
                    className="h-14 w-14 rounded-xl bg-white p-0.5 object-contain border border-slate-200 dark:border-slate-700 shadow-xs"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <p className="text-base font-bold text-[#08244E] dark:text-white leading-tight">{settings.portal_name}</p>
                    <p className="text-xs text-[#0891B2] dark:text-sky-400 font-medium">{settings.tagline}</p>
                  </div>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#08244E] dark:text-white">
                  Pusat Navigasi Digital {settings.institution_name}
                </h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Terinspirasi dari dermaga penghubung antar pulau di Kepulauan Seribu, <strong>{settings.portal_name}</strong> menjadi titik temu utama yang menyatukan berbagai sistem informasi kesehatan, layanan kepegawaian, pelaporan mutu, dan layanan pemerintah dalam satu antarmuka yang cepat, aman, dan siap dipasang di HP Anda.
                </p>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/50 p-3.5">
                    <p className="font-semibold text-[#0B2344] dark:text-white">Alamat Instansi</p>
                    <p className="mt-1">{settings.institution_address}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/50 p-3.5">
                    <p className="font-semibold text-[#0B2344] dark:text-white">Kontak Resmi</p>
                    <p className="mt-1">{settings.contact_email}</p>
                    <p>{settings.contact_phone}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-bold text-[#0B2344] dark:text-white mb-4">
              Pilar Layanan Digital Aktif
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 flex items-start gap-3.5"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: cat.color || '#0E5CAD' }}
                  >
                    <DynamicIcon name={cat.icon} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0B2344] dark:text-white">{cat.name}</h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
