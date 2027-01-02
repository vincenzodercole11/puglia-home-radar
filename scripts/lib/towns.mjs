// Comuni monitorati, con URL di ricerca Casa.it e Subito.it
const PROV_SUBITO_SLUG = {
  FG: 'foggia',
  BT: 'barletta-andria-trani',
  BA: 'bari',
  BR: 'brindisi',
  TA: 'taranto',
  LE: 'lecce',
};

function townSpec(
  municipality,
  macroArea,
  subZone,
  province,
  lat,
  lng,
  seaKm,
  avgEurSqm,
  casaSlug,
  subitoSlug,
  includeVillas = true
) {
  const pSlug = PROV_SUBITO_SLUG[province];
  const subitoUrls = subitoSlug
    ? [
        `https://www.subito.it/annunci-puglia/vendita/appartamenti/${pSlug}/${subitoSlug}/`,
        ...(includeVillas
          ? [`https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/${pSlug}/${subitoSlug}/`]
          : []),
      ]
    : [];
  return {
    municipality,
    macroArea,
    subZone,
    province,
    lat,
    lng,
    seaKm,
    avgEurSqm,
    casaUrl: `https://www.casa.it/vendita/residenziale/${casaSlug}/`,
    subitoUrls,
  };
}

// 45 Strategic Municipalities spanning ALL 7 Macrozone of Puglia
export const TARGET_TOWNS = [
  // 1. GARGANO, DAUNIA & TAVOLIERE (FG)
  townSpec('Vieste', 'gargano_daunia', 'gargano_costa', 'FG', 41.8821, 16.1795, 0.3, 2250, 'vieste', 'vieste'),
  townSpec('Peschici', 'gargano_daunia', 'gargano_costa', 'FG', 41.9472, 16.0138, 0.3, 2300, 'peschici', 'peschici', false),
  townSpec('Mattinata', 'gargano_daunia', 'gargano_costa', 'FG', 41.7088, 16.0518, 1.5, 1950, 'mattinata', 'mattinata', false),
  townSpec('Manfredonia', 'gargano_daunia', 'gargano_costa', 'FG', 41.6295, 15.9158, 0.4, 1480, 'manfredonia', 'manfredonia'),
  townSpec('Foggia', 'gargano_daunia', 'daunia_tavoliere', 'FG', 41.4622, 15.5446, 32.0, 1280, 'foggia', 'foggia', false),
  townSpec('Lucera', 'gargano_daunia', 'daunia_tavoliere', 'FG', 41.5082, 15.3359, 48.0, 980, 'lucera', 'lucera', false),
  townSpec("Monte Sant'Angelo", 'gargano_daunia', 'daunia_tavoliere', 'FG', 41.7067, 15.9554, 7.0, 1050, 'monte-sant-angelo', null, false),

  // 2. COSTA IMPERIALE BAT & ALTA MURGIA (BT)
  townSpec('Trani', 'bat', 'bat_costa', 'BT', 41.2737, 16.4162, 0.4, 2150, 'trani', 'trani'),
  townSpec('Barletta', 'bat', 'bat_costa', 'BT', 41.3196, 16.2819, 0.6, 1780, 'barletta', 'barletta'),
  townSpec('Bisceglie', 'bat', 'bat_costa', 'BT', 41.2409, 16.5022, 0.5, 1850, 'bisceglie', 'bisceglie'),
  townSpec('Margherita di Savoia', 'bat', 'bat_costa', 'BT', 41.3742, 16.1489, 0.2, 1550, 'margherita-di-savoia', 'margherita-di-savoia', false),
  townSpec('Andria', 'bat', 'bat_murgia_entroterra', 'BT', 41.2279, 16.2957, 11.5, 1420, 'andria', 'andria'),
  townSpec('Canosa di Puglia', 'bat', 'bat_murgia_entroterra', 'BT', 41.2225, 16.0664, 21.0, 980, 'canosa-di-puglia', 'canosa-di-puglia', false),

  // 3. TERRA DI BARI, COSTA SUD & MURGIA DEI TRULLI (BA)
  townSpec('Bari', 'terra_di_bari', 'bari_citta_costa_nord', 'BA', 41.1171, 16.8719, 0.8, 2350, 'bari', 'bari'),
  townSpec('Giovinazzo', 'terra_di_bari', 'bari_citta_costa_nord', 'BA', 41.1878, 16.6725, 0.3, 2050, 'giovinazzo', 'giovinazzo', false),
  townSpec('Molfetta', 'terra_di_bari', 'bari_citta_costa_nord', 'BA', 41.2012, 16.5983, 0.5, 1820, 'molfetta', 'molfetta', false),
  townSpec('Polignano a Mare', 'terra_di_bari', 'bari_costa_sud', 'BA', 40.9961, 17.2189, 0.3, 3150, 'polignano-a-mare', 'polignano-a-mare'),
  townSpec('Monopoli', 'terra_di_bari', 'bari_costa_sud', 'BA', 40.9522, 17.3021, 0.4, 2550, 'monopoli', 'monopoli'),
  townSpec('Alberobello', 'terra_di_bari', 'bari_murgia_trulli', 'BA', 40.784, 17.2375, 19.0, 2150, 'alberobello', 'alberobello', true),
  townSpec('Conversano', 'terra_di_bari', 'bari_murgia_trulli', 'BA', 40.9678, 17.1142, 9.0, 1580, 'conversano', 'conversano', false),
  townSpec('Altamura', 'terra_di_bari', 'bari_murgia_trulli', 'BA', 40.8273, 16.5529, 43.0, 1520, 'altamura', 'altamura', false),

  // 4. VALLE D'ITRIA & ALTO SALENTO (BR + Locorotondo/Martina)
  townSpec('Ostuni', 'valle_ditria_brindisi', 'valle_ditria', 'BR', 40.7289, 17.5773, 6.5, 2350, 'ostuni', 'ostuni'),
  townSpec('Cisternino', 'valle_ditria_brindisi', 'valle_ditria', 'BR', 40.7423, 17.4257, 13.5, 2050, 'cisternino', 'cisternino', true),
  townSpec('Ceglie Messapica', 'valle_ditria_brindisi', 'valle_ditria', 'BR', 40.6468, 17.5159, 17.0, 1550, 'ceglie-messapica', 'ceglie-messapica', true),
  townSpec('Locorotondo', 'valle_ditria_brindisi', 'valle_ditria', 'BA', 40.7534, 17.3282, 16.5, 2000, 'locorotondo', 'locorotondo', false),
  townSpec('Martina Franca', 'valle_ditria_brindisi', 'valle_ditria', 'TA', 40.7037, 17.3361, 22.0, 1550, 'martina-franca', 'martina-franca', true),
  townSpec('Fasano', 'valle_ditria_brindisi', 'alto_salento_brindisi', 'BR', 40.8351, 17.3601, 4.0, 2400, 'fasano', 'fasano'),
  townSpec('Carovigno', 'valle_ditria_brindisi', 'alto_salento_brindisi', 'BR', 40.7069, 17.6584, 5.5, 1850, 'carovigno', 'carovigno'),
  townSpec('Brindisi', 'valle_ditria_brindisi', 'alto_salento_brindisi', 'BR', 40.6327, 17.9418, 0.6, 1320, 'brindisi', 'brindisi', false),

  // 5. TARANTO, GRAVINE & DUNE IONICHE (TA)
  townSpec('Taranto', 'taranto_arco_ionico', 'taranto_citta_gravine', 'TA', 40.4644, 17.247, 0.5, 1150, 'taranto', 'taranto'),
  townSpec('Manduria', 'taranto_arco_ionico', 'taranto_dune_est', 'TA', 40.4028, 17.6331, 8.5, 1280, 'manduria', 'manduria'),
  townSpec('Maruggio', 'taranto_arco_ionico', 'taranto_dune_est', 'TA', 40.3228, 17.5714, 1.8, 1780, 'maruggio', 'maruggio'),
  townSpec('Pulsano', 'taranto_arco_ionico', 'taranto_dune_est', 'TA', 40.3845, 17.3556, 2.0, 1350, 'pulsano', 'pulsano', true),
  townSpec('Castellaneta', 'taranto_arco_ionico', 'taranto_citta_gravine', 'TA', 40.6288, 16.9389, 16.0, 1320, 'castellaneta', 'castellaneta', false),
  townSpec('Massafra', 'taranto_arco_ionico', 'taranto_citta_gravine', 'TA', 40.5886, 17.1147, 9.5, 1120, 'massafra', 'massafra', false),

  // 6. LECCE BAROCCA & SALENTO ADRIATICO (LE)
  townSpec('Lecce', 'salento_adriatico_lecce', 'salento_lecce_barocco', 'LE', 40.3515, 18.175, 11.0, 1750, 'lecce', 'lecce'),
  townSpec('Galatina', 'salento_adriatico_lecce', 'salento_lecce_barocco', 'LE', 40.1738, 18.1694, 17.0, 1080, 'galatina', 'galatina', false),
  townSpec('Maglie', 'salento_adriatico_lecce', 'salento_lecce_barocco', 'LE', 40.1194, 18.2991, 13.5, 1120, 'maglie', 'maglie', false),
  townSpec('Melendugno', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.2747, 18.4044, 1.2, 2050, 'melendugno', 'melendugno'),
  townSpec('Otranto', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.1439, 18.4912, 0.4, 2650, 'otranto', 'otranto', false),
  townSpec('Santa Cesarea Terme', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.036, 18.4589, 0.3, 2300, 'santa-cesarea-terme', null, false),
  townSpec('Castro', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.0067, 18.4239, 0.35, 2480, 'castro-le', null, false),

  // 7. SALENTO IONICO & CAPO DI LEUCA (LE)
  townSpec('Porto Cesareo', 'salento_ionico_leuca', 'salento_ionico', 'LE', 40.2633, 17.8924, 0.35, 2300, 'porto-cesareo', 'porto-cesareo'),
  townSpec('Nardò', 'salento_ionico_leuca', 'salento_ionico', 'LE', 40.1797, 18.0315, 4.5, 1620, 'nardo', 'nardo'),
  townSpec('Gallipoli', 'salento_ionico_leuca', 'salento_ionico', 'LE', 40.0559, 17.9926, 0.35, 2250, 'gallipoli', 'gallipoli'),
  townSpec('Ugento', 'salento_ionico_leuca', 'salento_ionico', 'LE', 39.9272, 18.1614, 4.5, 1750, 'ugento', 'ugento'),
  townSpec('Salve', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.8391, 18.2568, 1.5, 2100, 'salve', 'salve'),
  townSpec('Castrignano del Capo', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.8051, 18.3585, 1.0, 2150, 'castrignano-del-capo', null, false),
  townSpec('Tricase', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.9306, 18.3553, 2.5, 1450, 'tricase', 'tricase', false),
  townSpec('Specchia', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.9389, 18.2983, 11.0, 1120, 'specchia', null, false),
];
