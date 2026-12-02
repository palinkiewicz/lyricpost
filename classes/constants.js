const SONGS_TO_FETCH = 6;
const DOWNLOAD_SCALING_FACTOR = 4;
const SELECTION_ANIMATION_DELAY = 300;
const NEXT_LINE_ANIMATION_DELAY = 30;
const SEARCHING_FOR_SONG = 'Searching for your song...';
const SEARCHING_FOR_LYRICS = "Searching for song's lyrics...";
const DOWNLOADING = 'Downloading lyrics image...';
const NO_LYRICS_FOUND =
    'No lyrics found<br>You can still type your own lyrics by clicking here :)';
const NO_LYRICS_SELECTED =
    'No lyrics selected<br>You can still type your own lyrics by clicking here :)';
const SPOTIFY_LOGO =
    'https://upload.wikimedia.org/wikipedia/commons/2/26/Spotify_logo_with_text.svg';
const APPLE_MUSIC_LOGO =
    'https://upload.wikimedia.org/wikipedia/commons/9/9d/AppleMusic_2019.svg';

const FONT_STACKS = {
    default: '',
    arial: "Arial, 'Helvetica Neue', sans-serif",
    verdana: 'Verdana, Geneva, sans-serif',
    tahoma: 'Tahoma, Geneva, sans-serif',
    trebuchet: "'Trebuchet MS', Helvetica, sans-serif",
    times: "'Times New Roman', Times, serif",
    georgia: "Georgia, 'Times New Roman', serif",
    garamond: "Garamond, 'Times New Roman', serif",
    courier: "'Courier New', Courier, monospace",
    brush: "'Brush Script MT', cursive",
    'zh-TW': '"Poppins", "Noto Sans TC", sans-serif',
    'zh-CN': '"Poppins", "Noto Sans SC", sans-serif',
    'zh-HK': '"Poppins", "Noto Sans HK", sans-serif',
    ja: '"Poppins", "Noto Sans JP", sans-serif',
    ko: '"Poppins", "Noto Sans KR", sans-serif',
};

function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const full = h.length === 3
        ? h.split('').map((c) => c + c).join('')
        : h;
    return {
        r: parseInt(full.slice(0, 2), 16),
        g: parseInt(full.slice(2, 4), 16),
        b: parseInt(full.slice(4, 6), 16),
    };
}

function hexToRgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightColor(hex) {
    const { r, g, b } = hexToRgb(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

const TEXT_COLOR_ON_LIGHT = '#181818';
const TEXT_COLOR_ON_DARK = '#f0f0f0';

/**
 * Picks the text color that stays readable on a given background.
 * @param {string} background
 * @returns {string}
 */
function contrastingTextColor(background) {
    return isLightColor(background) ? TEXT_COLOR_ON_LIGHT : TEXT_COLOR_ON_DARK;
}

const BACKGROUND_SHADOW_COLOR = 'rgba(0, 0, 0, 0.25)';
const BACKGROUND_SHADOW_BORDER_RADIUS = 24;
const BACKGROUND_SHADOW_BLUR = 12;
const BACKGROUND_SHADOW_OFFSET_X = 0;
const BACKGROUND_SHADOW_OFFSET_Y = 4;
const BACKGROUND_TO_SHADOW_FACTOR = 4;

const PRESETS_STORAGE_KEY = 'lyricpost-presets';

/*
 * Presets never carry song-specific things (cover art, uploaded service tag).
 * A missing key leaves that control untouched — Spotify omits bgColor on
 * purpose so the random per-song background survives applying it.
 */
const BUILT_IN_PRESETS = [
    {
        name: 'Spotify',
        settings: {
            bgColor: '#cd6800',
            textColor: '#181818',
            width: 320,
            cornerRadius: 24,
            backgroundTransparency: 100,
            backgroundBlur: 12,
            additionalBg: false,
            backdropCover: false,
            fontFamily: 'default',
            fontSize: 20,
            letterSpacing: 0,
            lineSpacing: 150,
            layoutStyle: 'spotify',
            infoBg: 0,
            serviceTag: 'spotify',
            tagPosition: 'bottom',
            tagHeight: 24,
        },
    },
    {
        name: 'Apple Music',
        settings: {
            bgColor: '#181818',
            textColor: '#f0f0f0',
            width: 320,
            cornerRadius: 20,
            backgroundTransparency: 55,
            backgroundBlur: 24,
            additionalBg: true,
            backdropCover: true,
            fontFamily: 'arial',
            fontSize: 24,
            letterSpacing: 0,
            lineSpacing: 135,
            layoutStyle: 'apple',
            infoBg: 12,
            serviceTag: 'apple',
            tagPosition: 'info',
            tagHeight: 16,
        },
    },
];

const COLORS = [
    '#008fd1',
    '#549aab',
    '#8fc00c',
    '#729962',
    '#a2904e',
    '#cd6800',
    '#fc302f',
    '#d6337b',
    '#7b52ab',
    '#f0f0f0',
    '#181818',
];

const COUNTRY_STORAGE_KEY = 'lyricpost-country';

const COUNTRIES = [
    ['AD', 'Andorra'],
    ['AE', 'United Arab Emirates'],
    ['AF', 'Afghanistan'],
    ['AG', 'Antigua and Barbuda'],
    ['AI', 'Anguilla'],
    ['AL', 'Albania'],
    ['AM', 'Armenia'],
    ['AO', 'Angola'],
    ['AR', 'Argentina'],
    ['AT', 'Austria'],
    ['AU', 'Australia'],
    ['AW', 'Aruba'],
    ['AZ', 'Azerbaijan'],
    ['BA', 'Bosnia and Herzegovina'],
    ['BB', 'Barbados'],
    ['BD', 'Bangladesh'],
    ['BE', 'Belgium'],
    ['BF', 'Burkina Faso'],
    ['BG', 'Bulgaria'],
    ['BH', 'Bahrain'],
    ['BI', 'Burundi'],
    ['BJ', 'Benin'],
    ['BM', 'Bermuda'],
    ['BN', 'Brunei'],
    ['BO', 'Bolivia'],
    ['BR', 'Brazil'],
    ['BS', 'Bahamas'],
    ['BT', 'Bhutan'],
    ['BW', 'Botswana'],
    ['BY', 'Belarus'],
    ['BZ', 'Belize'],
    ['CA', 'Canada'],
    ['CD', 'Congo (DRC)'],
    ['CF', 'Central African Republic'],
    ['CG', 'Congo'],
    ['CH', 'Switzerland'],
    ['CI', "Côte d'Ivoire"],
    ['CL', 'Chile'],
    ['CM', 'Cameroon'],
    ['CN', 'China'],
    ['CO', 'Colombia'],
    ['CR', 'Costa Rica'],
    ['CV', 'Cape Verde'],
    ['CY', 'Cyprus'],
    ['CZ', 'Czechia'],
    ['DE', 'Germany'],
    ['DJ', 'Djibouti'],
    ['DK', 'Denmark'],
    ['DM', 'Dominica'],
    ['DO', 'Dominican Republic'],
    ['DZ', 'Algeria'],
    ['EC', 'Ecuador'],
    ['EE', 'Estonia'],
    ['EG', 'Egypt'],
    ['ER', 'Eritrea'],
    ['ES', 'Spain'],
    ['ET', 'Ethiopia'],
    ['FI', 'Finland'],
    ['FJ', 'Fiji'],
    ['FM', 'Micronesia'],
    ['FR', 'France'],
    ['GA', 'Gabon'],
    ['GB', 'United Kingdom'],
    ['GD', 'Grenada'],
    ['GE', 'Georgia'],
    ['GH', 'Ghana'],
    ['GM', 'Gambia'],
    ['GN', 'Guinea'],
    ['GQ', 'Equatorial Guinea'],
    ['GR', 'Greece'],
    ['GT', 'Guatemala'],
    ['GW', 'Guinea-Bissau'],
    ['GY', 'Guyana'],
    ['HK', 'Hong Kong'],
    ['HN', 'Honduras'],
    ['HR', 'Croatia'],
    ['HT', 'Haiti'],
    ['HU', 'Hungary'],
    ['ID', 'Indonesia'],
    ['IE', 'Ireland'],
    ['IL', 'Israel'],
    ['IN', 'India'],
    ['IQ', 'Iraq'],
    ['IS', 'Iceland'],
    ['IT', 'Italy'],
    ['JM', 'Jamaica'],
    ['JO', 'Jordan'],
    ['JP', 'Japan'],
    ['KE', 'Kenya'],
    ['KG', 'Kyrgyzstan'],
    ['KH', 'Cambodia'],
    ['KI', 'Kiribati'],
    ['KM', 'Comoros'],
    ['KN', 'Saint Kitts and Nevis'],
    ['KR', 'South Korea'],
    ['KW', 'Kuwait'],
    ['KY', 'Cayman Islands'],
    ['KZ', 'Kazakhstan'],
    ['LA', 'Laos'],
    ['LB', 'Lebanon'],
    ['LC', 'Saint Lucia'],
    ['LI', 'Liechtenstein'],
    ['LK', 'Sri Lanka'],
    ['LR', 'Liberia'],
    ['LS', 'Lesotho'],
    ['LT', 'Lithuania'],
    ['LU', 'Luxembourg'],
    ['LV', 'Latvia'],
    ['LY', 'Libya'],
    ['MA', 'Morocco'],
    ['MC', 'Monaco'],
    ['MD', 'Moldova'],
    ['ME', 'Montenegro'],
    ['MG', 'Madagascar'],
    ['MH', 'Marshall Islands'],
    ['MK', 'North Macedonia'],
    ['ML', 'Mali'],
    ['MM', 'Myanmar'],
    ['MN', 'Mongolia'],
    ['MO', 'Macau'],
    ['MR', 'Mauritania'],
    ['MS', 'Montserrat'],
    ['MT', 'Malta'],
    ['MU', 'Mauritius'],
    ['MV', 'Maldives'],
    ['MW', 'Malawi'],
    ['MX', 'Mexico'],
    ['MY', 'Malaysia'],
    ['MZ', 'Mozambique'],
    ['NA', 'Namibia'],
    ['NE', 'Niger'],
    ['NG', 'Nigeria'],
    ['NI', 'Nicaragua'],
    ['NL', 'Netherlands'],
    ['NO', 'Norway'],
    ['NP', 'Nepal'],
    ['NR', 'Nauru'],
    ['NZ', 'New Zealand'],
    ['OM', 'Oman'],
    ['PA', 'Panama'],
    ['PE', 'Peru'],
    ['PG', 'Papua New Guinea'],
    ['PH', 'Philippines'],
    ['PK', 'Pakistan'],
    ['PL', 'Poland'],
    ['PT', 'Portugal'],
    ['PW', 'Palau'],
    ['PY', 'Paraguay'],
    ['QA', 'Qatar'],
    ['RO', 'Romania'],
    ['RS', 'Serbia'],
    ['RU', 'Russia'],
    ['RW', 'Rwanda'],
    ['SA', 'Saudi Arabia'],
    ['SB', 'Solomon Islands'],
    ['SC', 'Seychelles'],
    ['SD', 'Sudan'],
    ['SE', 'Sweden'],
    ['SG', 'Singapore'],
    ['SI', 'Slovenia'],
    ['SK', 'Slovakia'],
    ['SL', 'Sierra Leone'],
    ['SM', 'San Marino'],
    ['SN', 'Senegal'],
    ['SO', 'Somalia'],
    ['SR', 'Suriname'],
    ['ST', 'São Tomé and Príncipe'],
    ['SV', 'El Salvador'],
    ['SZ', 'Eswatini'],
    ['TC', 'Turks and Caicos Islands'],
    ['TD', 'Chad'],
    ['TG', 'Togo'],
    ['TH', 'Thailand'],
    ['TJ', 'Tajikistan'],
    ['TL', 'Timor-Leste'],
    ['TM', 'Turkmenistan'],
    ['TN', 'Tunisia'],
    ['TO', 'Tonga'],
    ['TR', 'Turkey'],
    ['TT', 'Trinidad and Tobago'],
    ['TV', 'Tuvalu'],
    ['TW', 'Taiwan'],
    ['TZ', 'Tanzania'],
    ['UA', 'Ukraine'],
    ['UG', 'Uganda'],
    ['US', 'United States'],
    ['UY', 'Uruguay'],
    ['UZ', 'Uzbekistan'],
    ['VA', 'Vatican City'],
    ['VC', 'Saint Vincent and the Grenadines'],
    ['VE', 'Venezuela'],
    ['VG', 'British Virgin Islands'],
    ['VN', 'Vietnam'],
    ['VU', 'Vanuatu'],
    ['WS', 'Samoa'],
    ['YE', 'Yemen'],
    ['ZA', 'South Africa'],
    ['ZM', 'Zambia'],
    ['ZW', 'Zimbabwe'],
];
