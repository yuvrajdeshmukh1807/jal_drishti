/**
 * Interface text for the dashboard's navigation, headings and key labels.
 *
 * Hindi and Marathi are a first-pass preview covering menus and headings only;
 * they need review by native speakers before launch. Body copy stays in
 * English until then, and the language menu says so.
 */

const en = {
  'nav.overview': 'Overview',
  'nav.analyze': 'Analyze New Location',
  'nav.map': 'Groundwater Map',
  'nav.borewells': 'My Borewells',
  'nav.monitoring': 'Monitoring',
  'nav.alerts': 'Alerts',
  'nav.reports': 'Reports',
  'nav.settings': 'Settings',
  'nav.more': 'More',
  'nav.menu': 'Menu',

  'top.location': 'Current location',
  'top.notifications': 'Notifications',
  'top.language': 'Language',
  'top.profile': 'Your profile',
  'top.signOut': 'Sign out',
  'top.noNew': 'No new alerts',
  'top.seeAll': 'See all alerts',

  'greet.morning': 'Good Morning!',
  'greet.afternoon': 'Good Afternoon!',
  'greet.evening': 'Good Evening!',
  'welcome.title': 'Welcome to JalDrishti.',
  'welcome.message':
    'Water levels in your area are lower than usual for this time of year. Use water carefully and keep your readings up to date.',

  'sec.location': 'Your location',
  'sec.groundwater': 'Groundwater overview',
  'sec.actions': 'Quick actions',
  'sec.borewells': 'My borewells',
  'sec.alerts': 'Recent alerts',
  'sec.trend': 'Groundwater trend',

  'loc.village': 'Village',
  'loc.district': 'District',
  'loc.state': 'State',
  'loc.farm': 'Farm location',

  'act.analyze': 'Analyze New Location',
  'act.register': 'Register Existing Borewell',
  'act.map': 'Check Groundwater Map',
  'act.report': 'View Risk Report',

}

export type TranslationKey = keyof typeof en
type Dictionary = Record<TranslationKey, string>

const hi: Dictionary = {
  'nav.overview': 'अवलोकन',
  'nav.analyze': 'नई जगह की जाँच',
  'nav.map': 'भूजल नक्शा',
  'nav.borewells': 'मेरे बोरवेल',
  'nav.monitoring': 'निगरानी',
  'nav.alerts': 'चेतावनियाँ',
  'nav.reports': 'रिपोर्ट',
  'nav.settings': 'सेटिंग्स',
  'nav.more': 'और',
  'nav.menu': 'मेनू',

  'top.location': 'वर्तमान स्थान',
  'top.notifications': 'सूचनाएँ',
  'top.language': 'भाषा',
  'top.profile': 'आपकी प्रोफ़ाइल',
  'top.signOut': 'साइन आउट',
  'top.noNew': 'कोई नई चेतावनी नहीं',
  'top.seeAll': 'सभी चेतावनियाँ देखें',

  'greet.morning': 'सुप्रभात!',
  'greet.afternoon': 'नमस्कार!',
  'greet.evening': 'शुभ संध्या!',
  'welcome.title': 'जलदृष्टि में आपका स्वागत है।',
  'welcome.message':
    'आपके क्षेत्र में भूजल स्तर इस मौसम के सामान्य स्तर से नीचे है। पानी का उपयोग सोच-समझकर करें और अपनी रीडिंग समय पर दर्ज करते रहें।',

  'sec.location': 'आपका स्थान',
  'sec.groundwater': 'भूजल की स्थिति',
  'sec.actions': 'त्वरित कार्य',
  'sec.borewells': 'मेरे बोरवेल',
  'sec.alerts': 'हाल की चेतावनियाँ',
  'sec.trend': 'भूजल स्तर का रुझान',

  'loc.village': 'गाँव',
  'loc.district': 'ज़िला',
  'loc.state': 'राज्य',
  'loc.farm': 'खेत का स्थान',

  'act.analyze': 'नई जगह की जाँच करें',
  'act.register': 'मौजूदा बोरवेल दर्ज करें',
  'act.map': 'भूजल नक्शा देखें',
  'act.report': 'जोखिम रिपोर्ट देखें',

}

const mr: Dictionary = {
  'nav.overview': 'आढावा',
  'nav.analyze': 'नवीन जागेची तपासणी',
  'nav.map': 'भूजल नकाशा',
  'nav.borewells': 'माझ्या बोअरवेल',
  'nav.monitoring': 'निरीक्षण',
  'nav.alerts': 'इशारे',
  'nav.reports': 'अहवाल',
  'nav.settings': 'सेटिंग्ज',
  'nav.more': 'आणखी',
  'nav.menu': 'मेनू',

  'top.location': 'सध्याचे ठिकाण',
  'top.notifications': 'सूचना',
  'top.language': 'भाषा',
  'top.profile': 'तुमची प्रोफाइल',
  'top.signOut': 'साइन आउट',
  'top.noNew': 'नवीन इशारे नाहीत',
  'top.seeAll': 'सर्व इशारे पहा',

  'greet.morning': 'शुभ सकाळ!',
  'greet.afternoon': 'शुभ दुपार!',
  'greet.evening': 'शुभ संध्याकाळ!',
  'welcome.title': 'जलदृष्टीमध्ये आपले स्वागत आहे.',
  'welcome.message':
    'तुमच्या भागातील भूजल पातळी या हंगामातील नेहमीच्या पातळीपेक्षा खाली आहे. पाणी जपून वापरा आणि तुमच्या नोंदी वेळेवर करत राहा.',

  'sec.location': 'तुमचे ठिकाण',
  'sec.groundwater': 'भूजलाची स्थिती',
  'sec.actions': 'झटपट कृती',
  'sec.borewells': 'माझ्या बोअरवेल',
  'sec.alerts': 'अलीकडील इशारे',
  'sec.trend': 'भूजल पातळीचा कल',

  'loc.village': 'गाव',
  'loc.district': 'जिल्हा',
  'loc.state': 'राज्य',
  'loc.farm': 'शेताचे ठिकाण',

  'act.analyze': 'नवीन जागेची तपासणी करा',
  'act.register': 'सध्याची बोअरवेल नोंदवा',
  'act.map': 'भूजल नकाशा पहा',
  'act.report': 'जोखीम अहवाल पहा',

}

export const dictionaries = { en, hi, mr }

export type Language = keyof typeof dictionaries

export const languages: { code: Language; name: string; short: string }[] = [
  { code: 'en', name: 'English', short: 'EN' },
  { code: 'hi', name: 'हिन्दी', short: 'हि' },
  { code: 'mr', name: 'मराठी', short: 'म' },
]
