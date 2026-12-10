/**
 * Fotografiile produselor demo: înlocuitori cu licență liberă de pe Wikimedia Commons, până vin pozele reale.
 * Pe televizor și pe aspirator, marca a fost acoperită (de aici „adaptată”).
 */
export interface PhotoCredit {
  key: string;
  subject: string;
  by: string;
  licence: string;
  licenceUrl: string;
  page: string;
  adapted?: boolean;
}

export const PHOTO_CREDITS: PhotoCredit[] = [
  {
    key: "headphones",
    subject: "Căști over-ear",
    by: "Marcus-richardson",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0",
    page: "https://commons.wikimedia.org/wiki/File:Black_brown_headphones_wired.jpg",
  },
  {
    key: "tv",
    subject: "Televizor LCD",
    by: "CHG",
    licence: "Domeniu public",
    licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
    page: "https://commons.wikimedia.org/wiki/File:Mirai_LCD_TV.JPG",
    adapted: true,
  },
  {
    key: "laptop",
    subject: "Tabletă",
    by: "KK IN HK",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    page: "https://commons.wikimedia.org/wiki/File:Laptop_computer.jpeg",
  },
  {
    key: "robot",
    subject: "Robot de aspirare",
    by: "ajay_suresh",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    page: "https://commons.wikimedia.org/wiki/File:Robot_Vacuum_-_Charging_(50841204983).jpg",
  },
  {
    key: "watch",
    subject: "Ceas inteligent",
    by: "Unnerving duck",
    licence: "CC0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    page: "https://commons.wikimedia.org/wiki/File:PineTime_smartwatch.jpg",
  },
  {
    key: "ereader",
    subject: "E-reader",
    by: "117PXL",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    page: "https://commons.wikimedia.org/wiki/File:Ereader.jpg",
  },
  {
    key: "blocks",
    subject: "Piese de construcție",
    by: "Shixart1985",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    page: "https://commons.wikimedia.org/wiki/File:Colorful_plastic_building_blocks_scattered_on_a_table.jpg",
  },
  {
    key: "stickvac",
    subject: "Aspirator vertical",
    by: "Shixart1985",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    page: "https://commons.wikimedia.org/wiki/File:Cordless_vacuum_cleaner_in_the_kitchen_closeup.jpg",
    adapted: true,
  },
];
