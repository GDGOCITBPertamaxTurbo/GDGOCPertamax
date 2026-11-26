export const ALLOWED_COLLEGES = [
  'ITB',
  'PENS',
  'UNAIR',
  'Universitas Jember',
  'ITS',
] as const;

export type College = (typeof ALLOWED_COLLEGES)[number];

export const MAJORS_BY_COLLEGE: Record<College, string[]> = {
  ITB: [
    'Teknik Informatika',
    'Sistem dan Teknologi Informasi',
    'Teknik Elektro',
    'Teknik Mesin',
    'Teknik Sipil',
    'Arsitektur',
    'Matematika',
    'Desain Komunikasi Visual',
    'Sekolah Bisnis dan Manajemen',
  ],
  PENS: [
    'Teknik Informatika',
    'Teknik Elektronika',
    'Teknik Telekomunikasi',
    'Teknik Mekatronika',
    'Teknik Komputer',
    'Sains Data Terapan',
    'Teknologi Rekayasa Multimedia',
  ],
  UNAIR: [
    'Kedokteran',
    'Sistem Informasi',
    'Teknik Biomedis',
    'Ilmu Hukum',
    'Manajemen',
    'Akuntansi',
    'Psikologi',
    'Farmasi',
    'Ilmu Komunikasi',
  ],
  'Universitas Jember': [
    'Ilmu Komputer / Informatika',
    'Sistem Informasi',
    'Teknologi Informasi',
    'Agroteknologi',
    'Pendidikan Dokter',
    'Ilmu Hukum',
    'Ekonomi Pembangunan',
    'Teknik Sipil',
  ],
  ITS: [
    'Teknik Informatika',
    'Sistem Informasi',
    'Teknik Elektro',
    'Teknik Komputer',
    'Teknik Mesin',
    'Teknik Industri',
    'Desain Produk',
    'Statistika',
    'Arsitektur',
  ],
};

export function isValidCollege(value: string): value is College {
  return (ALLOWED_COLLEGES as readonly string[]).includes(value);
}

export function isValidMajorForCollege(college: College, major: string): boolean {
  return MAJORS_BY_COLLEGE[college].includes(major);
}
