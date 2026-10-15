// Default editable content, used by the demo backend. The live database is
// seeded with the same texts (supabase/migrations/*_pathways_seed.sql); keep
// the two in step when changing a default.
import type { Profession } from "@tusome/pathways-core";
import type { ContentMap } from "../i18n/index.tsx";

export const DEFAULT_CONTENT: ContentMap = {
  disclosure: {
    en: "TUSOME charges a one-time file-opening fee of TZS 50,000. Partner universities also pay TUSOME a commission when a student enrols; this does not change the fees you pay to the university or how we recommend programmes.",
    sw: "TUSOME inatoza ada ya kufungua faili ya mara moja ya TZS 50,000. Vyuo vikuu washirika pia huilipa TUSOME kamisheni mwanafunzi anapojiunga; hili halibadilishi ada unazolipa kwa chuo wala jinsi tunavyopendekeza programu.",
  },
  fee_terms: {
    en: "File-opening fee: TZS 50,000, paid once per student file.\n\nWhat it covers: unlimited consultations with TUSOME counsellors and follow-up with the universities you selected for [TO FILL: e.g. 12 months or one intake cycle].\n\nWhat it does not cover: university application fees, tuition, deposits, visa fees, medical checks, travel or accommodation.\n\nRefunds: [TO FILL].\n\nTUSOME cannot guarantee admission, a visa, a scholarship, a job or any immigration outcome.",
    sw: "Ada ya kufungua faili: TZS 50,000, hulipwa mara moja kwa kila faili la mwanafunzi.\n\nInachojumuisha: mashauriano bila kikomo na washauri wa TUSOME na ufuatiliaji na vyuo ulivyochagua kwa [TO FILL: mf. miezi 12 au mzunguko mmoja wa udahili].\n\nIsichojumuisha: ada za maombi ya chuo, karo, amana, ada za viza, vipimo vya afya, usafiri au malazi.\n\nKurejeshewa fedha: [TO FILL].\n\nTUSOME haiwezi kuhakikisha udahili, viza, ufadhili, ajira au matokeo yoyote ya uhamiaji.",
  },
  privacy: {
    en: "[TO FILL with legal adviser: privacy notice under the Personal Data Protection Act, 2022.]\n\nDraft points: who we are and how to contact us; what we collect and why; that we share your documents only with the universities you choose and only after you agree; how long we keep data; your rights to see, download, correct and ask us to delete your data; how to complain to the Personal Data Protection Commission.",
    sw: "[TO FILL pamoja na mshauri wa sheria: taarifa ya faragha chini ya Sheria ya Ulinzi wa Taarifa Binafsi, 2022.]",
  },
  faq: {
    en: "## Is this a sales agency?\nNo. We start with your career goal and look for the programme that fits you best, including options in Tanzania.\n\n## Do you guarantee admission or a visa?\nNo. Universities decide on admission and embassies decide on visas. We help you prepare a strong, complete application.\n\n## Are the fees on the results final?\nNo. They are indicative and are confirmed in writing before you apply.\n\n## How does TUSOME earn money?\nFrom the one-time file-opening fee and from commissions that partner universities pay when a student enrols. Commissions do not change your fees or our recommendations.",
    sw: "## Je, hii ni wakala wa mauzo?\nHapana. Tunaanza na lengo lako la kazi na kutafuta programu inayokufaa zaidi, ikiwemo chaguo ndani ya Tanzania.\n\n## Je, mnahakikisha udahili au viza?\nHapana. Vyuo huamua udahili na balozi huamua viza. Tunakusaidia kuandaa maombi kamili na imara.\n\n## Je, ada zilizo kwenye matokeo ni za mwisho?\nHapana. Ni makadirio na huthibitishwa kwa maandishi kabla hujaomba.\n\n## TUSOME hupata mapato vipi?\nKutoka ada ya mara moja ya kufungua faili na kamisheni ambazo vyuo washirika hulipa mwanafunzi anapojiunga. Kamisheni haibadilishi ada zako wala mapendekezo yetu.",
  },
  regulated_notice: {
    en: "This profession requires registration in Tanzania after graduation. Your counsellor will explain the current requirements.",
    sw: "Taaluma hii inahitaji usajili Tanzania baada ya kuhitimu. Mshauri wako atakueleza masharti ya sasa.",
  },
};

export const DEFAULT_PROFESSIONS: Profession[] = [
  { id: "doctor", nameEn: "Doctor", nameSw: "Daktari", aliases: ["Medical doctor", "Physician", "Daktari wa binadamu", "MBBS", "MD"], fields: ["medicine"], regulated: true },
  { id: "nurse", nameEn: "Nurse", nameSw: "Muuguzi", aliases: ["Nursing", "Uuguzi", "Nurse midwife"], fields: ["nursing"], regulated: true },
  { id: "pharmacist", nameEn: "Pharmacist", nameSw: "Mfamasia", aliases: ["Pharmacy", "Famasia"], fields: ["pharmacy"], regulated: true },
  { id: "software_engineer", nameEn: "Software Engineer", nameSw: "Mhandisi wa Programu", aliases: ["Programmer", "Software developer", "Computer scientist"], fields: ["computing"], regulated: false },
  { id: "civil_engineer", nameEn: "Civil Engineer", nameSw: "Mhandisi wa Ujenzi", aliases: ["Civil engineering"], fields: ["civil_engineering"], regulated: true },
  { id: "accountant", nameEn: "Accountant", nameSw: "Mhasibu", aliases: ["Accounting", "Uhasibu", "Auditor"], fields: ["accounting", "business"], regulated: false },
  { id: "business_manager", nameEn: "Business Manager", nameSw: "Meneja wa Biashara", aliases: ["Business administration", "MBA", "Biashara"], fields: ["business"], regulated: false },
  { id: "lawyer", nameEn: "Lawyer", nameSw: "Mwanasheria", aliases: ["Advocate", "Wakili", "Law", "Sheria"], fields: ["law"], regulated: true },
  { id: "architect", nameEn: "Architect", nameSw: "Msanifu Majengo", aliases: ["Architecture", "Usanifu majengo"], fields: ["architecture"], regulated: true },
  { id: "data_scientist", nameEn: "Data Scientist", nameSw: "Mwanasayansi wa Data", aliases: ["Data analyst", "Data science"], fields: ["data_science", "computing"], regulated: false },
];
