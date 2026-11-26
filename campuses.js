"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAJORS_BY_COLLEGE = exports.ALLOWED_COLLEGES = void 0;
exports.isValidCollege = isValidCollege;
exports.isValidMajorForCollege = isValidMajorForCollege;
exports.ALLOWED_COLLEGES = [
    'ITB',
    'PENS',
    'UNAIR',
    'Universitas Jember',
    'ITS',
];
exports.MAJORS_BY_COLLEGE = {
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
function isValidCollege(value) {
    return exports.ALLOWED_COLLEGES.includes(value);
}
function isValidMajorForCollege(college, major) {
    return exports.MAJORS_BY_COLLEGE[college].includes(major);
}
