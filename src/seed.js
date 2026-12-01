// Seeded demo world for Las Vegas. Everything here is sample data: edit it to match the stage demo.
// Cinema addresses are real; showtimes, prices, seat counts and restaurants are invented — verify before the demo.

export const HOME = { name: 'Home', area: 'Summerlin', lat: 36.1880, lng: -115.2970 };

export const FAMILY = {
  label: 'your family',
  members: [
    { name: 'You', age: 42, role: 'adult' },
    { name: 'Maya', age: 40, role: 'adult' },
    { name: 'Allen', age: 11, role: 'child' },
    { name: 'Zoe', age: 7, role: 'child' },
  ],
  prefs: {
    // Weekend movie nights: start in this window so the kids are home by ~10:30 pm.
    weekendShowWindow: ['17:00', '19:45'],
    dinnerBeforeShow: true,
    seatsTogether: true,
  },
};

// Recurring calendar, keyed by weekday (0 = Sunday … 6 = Saturday).
export const CALENDAR = {
  6: [
    { who: 'Allen', what: 'tennis lesson', start: '09:00', end: '10:30', where: 'Darling Tennis Center' },
  ],
};

export const MOVIES = [
  {
    id: 'ramayana',
    title: 'Ramayana: Part One',
    spokenTitle: 'Ramayana',
    aliases: ['ramayana', 'ramayan', 'ramayana part one', 'ramayana part 1'],
    year: 2026,
    director: 'Nitesh Tiwari',
    runtimeMin: 165, // placeholder until TMDB has it
    rating: 'NR',
    languages: ['Hindi', 'English subtitles'],
    synopsis: 'An epic adaptation of the ancient Indian story of Prince Rama, his wife Sita, and the demon king Ravana.',
    cast: [
      { actor: 'Ranbir Kapoor', role: 'Lord Rama' },
      { actor: 'Yash', role: 'Ravana' },
      { actor: 'Sai Pallavi', role: 'Sita' },
      { actor: 'Sunny Deol', role: 'Hanuman' },
      { actor: 'Ravi Dubey', role: 'Lakshmana' },
    ],
    poster: null,
    trailer: 'https://www.youtube.com/results?search_query=Ramayana+Part+One+official+trailer',
  },
];

export const CINEMAS = [
  {
    id: 'rrk', name: 'Regal Red Rock', short: 'Red Rock', address: '11011 W Charleston Blvd, Las Vegas, NV',
    lat: 36.1574, lng: -115.3127,
    prices: { standard: { adult: 16.5, child: 13 }, rpx: { adult: 20, child: 17 } },
  },
  {
    id: 'orl', name: 'Century Orleans 18 & XD', short: 'the Orleans', address: '4500 W Tropicana Ave, Las Vegas, NV',
    lat: 36.1027, lng: -115.2017,
    prices: { standard: { adult: 14.5, child: 11.5 }, xd: { adult: 19, child: 16 } },
  },
  {
    id: 'tsq', name: 'AMC Town Square 18', short: 'Town Square', address: '6587 Las Vegas Blvd S, Las Vegas, NV',
    lat: 36.0717, lng: -115.1726,
    prices: { standard: { adult: 17, child: 14 }, imax: { adult: 23, child: 20 } },
  },
];

// Showtimes for the movie on any demo day. seatsTogether = largest block of adjacent seats left.
export const SHOWTIMES = {
  ramayana: [
    { cinema: 'rrk', time: '13:15', format: 'standard', seatsTogether: 22 },
    { cinema: 'rrk', time: '16:40', format: 'standard', seatsTogether: 9 },
    { cinema: 'rrk', time: '18:30', format: 'standard', seatsTogether: 6 },
    { cinema: 'rrk', time: '19:20', format: 'rpx', seatsTogether: 3 },
    { cinema: 'rrk', time: '21:45', format: 'standard', seatsTogether: 30 },
    { cinema: 'orl', time: '15:00', format: 'xd', seatsTogether: 18 },
    { cinema: 'orl', time: '19:10', format: 'xd', seatsTogether: 8 },
    { cinema: 'orl', time: '19:40', format: 'standard', seatsTogether: 12 },
    { cinema: 'tsq', time: '12:30', format: 'standard', seatsTogether: 25 },
    { cinema: 'tsq', time: '17:15', format: 'imax', seatsTogether: 4 },
    { cinema: 'tsq', time: '18:45', format: 'standard', seatsTogether: 10 },
    { cinema: 'tsq', time: '20:30', format: 'imax', seatsTogether: 14 },
  ],
};

// Dinner spots by cinema. Names are placeholders: verify, or set GOOGLE_PLACES_KEY for live results.
export const RESTAURANTS = {
  rrk: [
    { name: 'Yard House', cuisine: 'American', walkMin: 2, rating: 4.4, price: '$$', kidFriendly: true, opens: '11:00', closes: '23:00' },
    { name: 'Grand Café', cuisine: 'Diner', walkMin: 3, rating: 4.1, price: '$', kidFriendly: true, opens: '00:00', closes: '23:59' },
  ],
  orl: [
    { name: 'Courtyard Pizza', cuisine: 'Pizza', walkMin: 3, rating: 4.2, price: '$', kidFriendly: true, opens: '11:00', closes: '22:00' },
  ],
  tsq: [
    { name: 'Texas de Brazil', cuisine: 'Brazilian steakhouse', walkMin: 4, rating: 4.5, price: '$$$', kidFriendly: true, opens: '16:00', closes: '22:00' },
    { name: 'Yard House', cuisine: 'American', walkMin: 3, rating: 4.3, price: '$$', kidFriendly: true, opens: '11:00', closes: '00:00' },
  ],
};

export const WEATHER_FALLBACK = { tempF: 58, summary: 'clear' };
