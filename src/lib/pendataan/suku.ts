/**
 * Pilihan suku untuk pendataan usia nikah. Sumber: Wikipedia "Kelompok etnik
 * di Indonesia" (diakses 21 Des 2026; dasar Sensus Penduduk BPS 2010, yang
 * mencatat 1.331 kategori suku). Suku terbesar (klasifikasi baru Sensus 2010)
 * ditaruh paling atas, sisanya (±760 nama, semua yang tercantum per wilayah
 * di halaman itu) urut abjad tanpa nama ganda. Responden
 * tetap boleh mengetik suku lain.
 */
const SUKU_TERBESAR = [
  "Jawa",
  "Sunda",
  "Melayu",
  "Batak",
  "Madura",
  "Betawi",
  "Minangkabau",
  "Bugis",
  "Banjar",
  "Bali",
  "Aceh",
  "Dayak",
  "Sasak",
  "Tionghoa",
  "Makassar",
  "Lampung",
  "Palembang",
  "Gorontalo",
  "Minahasa",
  "Nias",
];

const PER_WILAYAH = [
  // Sumatra
  "Batak, Alas, Angkola, Kluet, Karo, Mandailing, Pakpak, Boang, Kelasen, Keppas, Pegagan, Simsim, Simalungun, Singkil, Toba, Melayu, Asahan, Bangka, Belitung, Bengkulu, Deli, Langkat, Riau, Serdang, Tamiang, Minangkabau, Aneuk Jamee, Kampar, Mukomuko, Pesisir, Aji, Basemah, Enim, Gedam, Gumai, Jambi, Kaur, Kerinci, Kikim, Kisam, Lahat, Lematang, Lembak, Lintang, Musi, Nasal, Ogan, Palembang, Pekal, Penesak, Rambang, Rawas, Saling, Sekayu, Semende, Serawai, Akit, Batin, Batin Sembilan, Bonai, Duano, Kubu, Lubu, Laut, Mapur, Petalangan, Sakai, Sawang, Sekak, Talang Mamak, Lampung, Abung, Daya, Saibatin, Pepadun, Kayu Agung, Komering, Krui, Peminggir, Pubian, Ranau, Sungkai, Enggano, Haloban, Lekon, Mentawai, Nias, Sigulai, Simeulue, Aceh, Gayo, Mante, Rejang",
  // Jawa
  "Baduy, Banten, Bawean, Betawi, Cirebon, Indo, Jawa, Kalang, Kangean, Madura, Osing, Sunda, Tengger",
  // Nusa Tenggara
  "Abui, Adang, Adonara, Alor, Amarasi, Anakalangu, Atoni, Bali, Bilba, Bima, Blagar, Boti, Bunak, Dela-Oenale, Dengka, Dhao, Ende, Hamap, Helong, Ile Ape, Kabola, Kafoa, Kamang, Kambera, Kedang, Kelon, Kemak, Ke'o, Kepo', Kodi, Komodo, Kui, Kula, Lamaholot, Lamalera, Lamatuka, Lamboya, Lamma, Laura, Lembata Barat, Lembata Selatan, Levuka, Lewo Eleng, Lewotobi, Lio, Lole, Melayu Loloan, Kupang, Larantuka, Mamboru, Manggarai, Nage, Nedebang, Ngada, Ngada Timur, Palue, Rajong, Rembong, Retta, Ringgou, Riung, Rongga, Sabu, Sasak, Sawila, Sika, So'a, Sumba, Sumbawa, Tambora, Tereweng, Termanu, Tetun, Tewa, Tii, Uab Meto, Wae Rana, Wanukaka, Wejewa, Wersing",
  // Kalimantan
  "Abal, Agabag, Ampanang, Aoheng, Bahau, Bakati', Bekati' Rara, Bekati' Sara, Bakumpai, Banjar, Basap, Bawo, Benyadu', Bentian, Benuaq, Berau, Bidayuh, Biatah, Bukar-Sadong, Bolongan, Bukit, Pitap, Bukitan, Burusu, Dayak, Dusun, Deyah, Malang, Witu, Embaloh, Iban, Mualang, Seberuang, Jangkang, Kanayatn, Kayan, Busang, Mahakam, Sungai Kayan, Mendalam, Wahau, Kebahan, Kelabit, Kembayan, Keninjal, Kenyah, Kelinyau, Lebu' Kulit, Kohin, Krio, Kutai, Kota Bangun, Tenggarong, Lawangan, Lengilu, Lun Bawang, Ma'anyan, Mali, Mayau, Modang, Ngaju, Barangas, Katingan, Okolod, Ot Danum, Limbai, Paku, Pasir, Pesaguan, Punan, Aput, Bukat, Hovongan, Kereho, Merap, Tubu, Putoh, Ribun, Sa'ban, Sambas, Sanggau, Segai, Selungai Murut, Semandang, Sembakung Murut, Siang Murung, Tagal Murut, Taman, Tausug, Tawoyan, Tidung, Tunjung, Uma' Lasan, Uma' Lung, Wehea",
  // Sulawesi
  "Andio, Aralle-Tabulahan, Bada, Bahonsuai, Bajau, Balaesang, Balantak, Bambam, Banggai, Bantik, Baras, Batui, Behoa, Bentong, Bintauna, Boano, Bobongko, Bolango, Bonerate, Budong-Budong, Bugis, Bungku, Buol, Busoa, Buton, Ciacia, Kulisusu, Lasalimu, Wolio, Campalagian, Dakka, Dampelas, Dondo, Duri, Enrekang, Gorontalo, Kaidipang, Kaili, Kaili Da'a, Kaili Ledo, Kaili Unde, Kaimbulawa, Kalao, Kalumpang, Kamaru, Kioko, Kodeoha, Konjo Pegunungan, Konjo Pesisir, Koroni, Kumbewaha, Laiyolo, Lauje, Lemolang, Liabuku, Lindu, Lolak, Luwu, Maiwa, Makassar, Manado, Malimpung, Mamasa, Mamuju, Mandar, Minahasa, Moma, Mongondow, Mori, Mori Atas, Mori Bawah, Moronene, Muna, Napu, Onda'e, Padoe, Pamona, Panasuan, Pancana, Pannei, Pebato, Pendau, Polahi, Ponosakan, Rahambuu, Rampi, Ratahan, Saluan, Sangir, Sarudu, Sedoa, Seko Padang, Seko Tengah, Selayar, Suwawa, Taje, Tajio, Talaud, Taloki, Talondo', Toala', Tolaki, Tomadino, Tombelala, Tombulu, Tomini, Tondano, Tonsawang, Tonsea, Tontemboan, Topoiyo, Toraja, Totoli, Tukang Besi Selatan, Tukang Besi Utara, Ulumanda', Uma, Wana, Waru, Wawonii, Wotu",
  // Maluku
  "Alfur, Alune, Amahai, Ambelau, Ambon, Aputai, Asilulu, Babar Tenggara, Babar Utara, Bacan, Banda, Barakai, Bati, Batuley, Benggoi, Bobot, Buli, Buru, Dai, Damar Barat, Damar Timur, Dawera-Daweloor, Dobel, Elpaputih, Emplawas, Fordata, Galela, Gamkonora, Gane, Gebe, Geser-Gorom, Gorap, Haruku, Hitu, Horuru, Hoti, Huaulu, Hukumina, Hulung, Ibu, Ili'uun, Imroing, Kadai, Kaibobo, Kamarian, Kao, Karey, Kayeli, Kei, Kisar, Koba, Kola, Kompane, Kur, Laba, Laha, Larike-Wakasihu, Latu, Leti, Liana-Seti, Lisabata-Nuniali, Lisela, Lola, Loloda, Lorang, Loun, Luang, Luhu, Maba, Makian Barat, Makian Timur, Mangole, Manipa, Manombai, Manusela, Mariri, Masarete, Masela Barat, Masela Tengah, Masela Timur, Masiwang, Modole, Moksela, Naka'ela, Nila, Nuaulu, Nusa Laut, Oirata, Pagu, Palumata, Patani, Paulohi, Perai, Piru, Roma, Sahu, Salas, Saleman, Saparua, Sawai, Seit-Kaitetu, Selaru, Seluwasan, Sepa, Serili, Serua, Sula, Tabaru, Taliabu, Talur, Tarangan Barat, Tarangan Timur, Tela-Masbuar, Teluti, Teor, Ternate, Te'un, Tidore, Tobelo, Tugun, Togutil, Tulehu, Ujir, Waioli, Watubela, Wemale, Yalahatan, Yamdena",
  // Papua
  "Abinomn, Abun, Airoran, Ambai, Amungme, Anasi, Ansus, Arandai, Arfak, Hatam, Moile, Sough, Meyah, Arguni, Asmat, Atohwaim, Auye, Awbono, Awera, Awyi, Awyu, Bagusa, Baham, Barapasi, Bauzi, Bayono, Bedoanas, Beneraf, Berik, Betaf, Biak, Biga, Biritai, Bonggo, Burate, Burmeso, Burumakok, Buruwai, Busami, Citak, Dabe, Damal, Dani, Dao, Dem, Demisa, Dera, Diebroud, Dineor, Diuwe, Doutai, Duriankere, Dusner, Duvle, Edopi, Ekari, Elseng, Emem, Eritai, Erokwanas, Fayu, Fedan, Foau, Gresi, Hupla, Iau, Iha, Imekko, Kais, Puragi, Kaburi, Kokoda, Irarutu, Iresim, Isirawa, Itik, Iwur, Kaiy, Kalabra, Kamberau, Kamoro, Kapauri, Kaptiau, Karas, Kaure, Kauwera, Kayagar, Kayupulau, Kehu, Keijar, Kemberano, Kembra, Kemtuik, Ketengban, Ketum, Kimaghima, Kimki, Kimyal, Kirikiri, Kofei, Kombai, Komyandaret, Konda, Koneraw, Kopkaka, Korowai, Kosare, Kowiai, Kuri, Kurudu, Kwer, Kwerba, Kwerisa, Kwesten, Kwinsu, Lani, Lepki, Liki, Maden, Maibrat, Ayamaru, Karon Dori, Mare, Aifat, Aitinyo, Mairasi, Mander, Mandobo, Manem, Mapia, Marau, Marind, Kanum, Yei, Masimasi, Massep, Matbat, Mawes, Ma'ya, Mek, Mekwei, Meoswar, Mer, Mlap, Moi, Molof, Mombum, Momuna, Moni, Mora, Morai, Morori, Moskona, Mpur, Munggui, Murkim, Muyu, Nafri, Nakai, Namla, Narau, Ndom, Nduga, Ngalik, Ngalum, Nggem, Nimboran, Ninggerum, Nisa, Obokuitai, Onin, Ormu, Orya, Papasena, Papuma, Pom, Rasawa, Riantana, Roon, Samarokena, Saponi, Sauri, Sause, Saweru, Sawi, Seget, Sekar, Semimi, Sempan, Sentani, Serui-Laut, Sikaritai, Skou, Sobei, Sowanda, Sowari, Sunum, Tabla, Taikat, Tamagario, Tanahmerah, Tandia, Tangko, Tarpia, Tause, Tebi, Tefaro, Tehit, Tobati, Tofanma, Towei, Trimuris, Tsaukambo, Tunggare, Una, Uruangnirin, Usku, Viid, Vitou, Wabo, Waigeo, Walak, Wambon, Wandamen, Wanggom, Wano, Warembori, Wares, Waris, Waritai, Waropen, Woi, Wolai, Woria, Yahadian, Yali, Yaqay, Yarsun, Yaur, Yawa, Yeretuar, Yetfa, Yoke, Zorop",
  // Keturunan
  "Arab, India",
]
  .join(", ")
  .split(", ");

export const SUKU_LAINNYA = "Lainnya";

export const DAFTAR_SUKU: readonly string[] = Array.from(
  new Set([...SUKU_TERBESAR, ...PER_WILAYAH.sort((a, b) => a.localeCompare(b, "id"))]),
);
