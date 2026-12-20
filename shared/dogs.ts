// Picker order is independent of the sprite IDs in profiles and saved games.
export const dogs = {
  Nora: { avatar: 3, breed: 'Samoyed' },
  Otis: { avatar: 1, breed: 'Great Dane' },
  Penny: { avatar: 4, breed: 'Cavalier King Charles Spaniel' },
  Helen: { avatar: 6, breed: 'Collie' },
  Howie: { avatar: 7, breed: 'Akita' },
  Daisy: { avatar: 9, breed: 'Papillon' },
  Kylo: { avatar: 8, breed: 'Husky' },
  Maddox: { avatar: 10, breed: 'White Shepherd' },
  Zepple: { avatar: 2, breed: 'German Shepherd' },
  'Blonde Monty': { avatar: 0, breed: 'Blonde Doodle' },
  'Pom Monty': { avatar: 5, breed: 'Orange Pomeranian' },
  Sunny: { avatar: 11, breed: 'Toy Poodle' },
  Cleo: { avatar: 12, breed: 'Fawn dog with a black mask' },
  Willow: { avatar: 13, breed: 'Fluffy black and tan dog' },
  Frankie: { avatar: 14, breed: 'Tan mix with upright ears' },
  Hakka: { avatar: 15, breed: 'Brown mix with one folded ear' },
  Cocoa: { avatar: 16, breed: 'Black Pug mix' },
  Monty: { avatar: 17, breed: 'Black Poodle' },
  Barkley: { avatar: 18, breed: 'Brown and white curly dog' },
  'Lucy Loo': { avatar: 19, breed: 'Miniature Schnauzer' },
  Sadie: { avatar: 20, breed: 'Curly brown dog with a silver muzzle' },
  Lady: { avatar: 21, breed: 'Fluffy white dog with dark ears' },
  Willa: { avatar: 22, breed: 'Silver and cream dog with a black mask' },
  Toto: { avatar: 23, breed: 'Black and white Border Collie' },
} as const

export const portraits = Object.entries(dogs).map(([name, dog]) => ({ name, ...dog }))
