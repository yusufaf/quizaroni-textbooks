/**
 * Entries that read cleanly but are wrong, misleading without the rest of the
 * page, or right for only some people or places. As "phrase = meaning".
 */
export const LEFT_OUT: Record<string, string[]> = {
    fr: [
        'horaire = hourly',
        'bouchon = queue',
        'soda (m.) = club soda',
        'Pouvez-vous me le faire changer ? = Can you change it (the money) for me?',
        'les Pâques = Easter',
        'un citron vert / un limon / une lime = a lime',
        "C'est une erreur. = It was a misunderstanding.",
        "Un autre pour la table, s'il vous plaît. = Another round, please.",
        "Je me suis blessé. = I've been injured.",
        "Je ne suis pas intéressé. = I'm not interested.",
        "Un demi, s'il-vous-plaît. = A quarter litre of beer, please",
        'Acceptez-vous les livres Sterling ? = Do you accept British pounds?',
        'du radis = radish',
        'des cassis = blackcurrant',
        'et demie / et demi = half-past',
        "Pouvez-vous me faire le change sur un chèque de voyage ? = Can you change a traveler's check for me?",
        'Arrêtez ! Au viol ! = Stop! Rapist!',
        "Vous me trompez. = You're cheating me.",
        "Bon, je la prends. = OK, I'll take it.",
        // It's on a Monday.
        "l'Action de grâce = Thanksgiving (2nd Su of Oct, Canada)",
    ],
    de: [
        'Kaffee = tea (meal)',
        'verschlucken = Swallowed',
        'brechen = Vomiting',
        'England = England, Wales, Scotland, Northern Ireland, and Ireland',
        'Ich möchte die Spaghetti, ohne Käse = Without, e.g. I would like spaghetti without cheese',
        'Grippe = Cold/flu',
        'krank = Sick/uncomfortable',
        'juckend = Itchy/ticklish',
        'Bahnhof = train station/bus terminal',
        'Haben Sie etwas ruhigeres? = Do you have anything quieter?',
        'a la carte = à la carte',
        'Eine Halbe, bitte. = Half a liter, please. (of beer)',
        'Mineralwasser = club soda',
        'purpurrot / violett / lila = purple',
        'Mineralwasser / Sprudel(-wasser) = (bubbly) water',
        'Noch einen(m)/eine(f)/eins(n), bitte. = One more, please.',
        "Sie wollen mich abzocken. = You're cheating me.",
        'Schönen Abend noch. = Good night.',
        'Krankenschwester = Nurse',
        'Weißrussland = Belarus',
        'Amt = department',
        'Halt! Ein Dieb! = Stop! Thief!',
        'Vereinigtes Königreich = The UK/Great Britain',
        // Twice in the same section.
        'Ich bin krank. = I am sick.',
        'Ich bin verletzt. = I am hurt.',
    ],
    it: [
        "C'e una cassaforte? = Is there a safe?",
        'tè = tea (meal)',
        "Non son interessato. (male) / Non son interessata. (female) = I'm not interested.",
        'Scusi, cameriere?(m)/cameriera?(f) = Excuse me, waiter? (getting attention of server)',
        'Potrebbe pulire il tavolo, per favore? = Please clear the table.',
        'svolta = bend',
        'Una soda. = A soda.',
        'dopo domani = day after tomorrow',
        'Un altro, per favore. = One more, please.',
        'Un boccale, per favore. = A pint, please.',
        'Così = So',
        "Mi state imbrogliando. = You're cheating me.",
        "Va bene, la prendo. = OK, I'll take it.",
    ],
    es: [
        '¡Un brindi! = A toast!',
        '¡Para ladrón! = Stop thief!',
        'Que pase (formal)/pases (informal) un buen día = Have a good day',
        "23 de febrero, date of a failed coup d'état in Spain = 23-F",
        "He acabado, terminé = I'm finished.",
        'avión = aeroplane/airline',
        'carro = car',
        'Gire/doble/da vuelta a la izquierda. = Turn left.',
        'Gire/doble/da vuelta a la derecha. = Turn right.',
        '¿Dónde está aduanas? = Where is customs?',
        '¿Puede enseñarme/mostrarme en el mapa? = Can you show me on the map?',
        'hacia arriba = uphill',
        'hacia abajo = downhill',
        'bocado = snack',
        '¿Puedo entrar a la cocina? = Can I look in the kitchen?',
        '¿Sirve usted el alcohol? = Do you serve alcohol?',
        'no aparcar / no estacionar / no aparcamiento = no parking',
        'comida precio fijo = fixed-price meal',
        'Necesito cambio pequeño. = I need small change.',
        'agua gaseosa = (bubbly) water',
        '¿A qué hora usted cierra? = What time do you close?',
        'jugo = juice',
        'comida = lunch',
        'STOP = STOP (on a street sign)',
        'frijoles = beans',
        'ternera = beef',
        "Muy bien, la tomaré. = OK, I'll take it.",
        'Yo confieso = I confess.',
    ],
};

/**
 * Entries whose answers are joined in a way the app can't take apart, such as
 * "un auto/coche", with each answer written out. By "phrase = meaning".
 */
export const WRITTEN_OUT: Record<string, Record<string, string>> = {
    fr: {
        "D'accord, je le/la prends. = OK, I'll take it.":
            "D'accord, je le prends. / D'accord, je la prends.",
    },
    de: {
        'Ich brauche deine/Ihre Hilfe. = I need your help.':
            'Ich brauche deine Hilfe. / Ich brauche Ihre Hilfe.',
        'Kann ich dein/Ihr Telefon benutzen? = Can I use your phone?':
            'Kann ich dein Telefon benutzen? / Kann ich Ihr Telefon benutzen?',
        'Kann ich dein/Ihr Handy benutzen? = Can I use your mobile?':
            'Kann ich dein Handy benutzen? / Kann ich Ihr Handy benutzen?',
        'Kannst du/Können Sie mir das auf der Karte zeigen? = Can you show me on the map?':
            'Kannst du mir das auf der Karte zeigen? / Können Sie mir das auf der Karte zeigen?',
    },
    it: {
        // The page's first answer is for speaking to several people.
        'Potreste mostrarmelo sulla mappa/carta stradale? = Can you show (it to) me on the map?':
            'Potrebbe mostrarmelo sulla mappa? / Potrebbe mostrarmelo sulla carta stradale?',
        'Posso avere una borsa/un sacchetto? = Can I have a bag?':
            'Posso avere una borsa? / Posso avere un sacchetto?',
    },
    es: {
        'Perdí la cartera/billetera. = I lost my wallet.':
            'Perdí la cartera. / Perdí la billetera.',
        '¿Hay alguna especialidad regional/de la zona? = Is there a local specialty?':
            '¿Hay alguna especialidad regional? / ¿Hay alguna especialidad de la zona?',
        "Soy vegetariano/-na. = I'm a vegetarian.":
            'Soy vegetariano. / Soy vegetariana.',
        'Quiero alquilar un auto/coche/carro. = I want to rent a car.':
            'Quiero alquilar un auto. / Quiero alquilar un coche. / Quiero alquilar un carro.',
        'intersección, cruce = junction/crossroads/intersection':
            'intersección / cruce',
        '¡Socorro!, ¡Ayuda! = Help!': '¡Socorro! / ¡Ayuda!',
        '¡Cuidado!, ¡Ojo! = Look out!': '¡Cuidado! / ¡Ojo!',
        '¡Márchese!, ¡Váyase! = Go away!': '¡Márchese! / ¡Váyase!',
        "Estoy enfermo/ma, Me siento mal. = I'm ill.":
            'Estoy enfermo. / Estoy enferma. / Me siento mal.',
    },
};
