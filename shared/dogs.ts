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
  Yuki: { avatar: 0, breed: 'Shiba Inu' },
  Hank: { avatar: 5, breed: 'Bloodhound' },
  Sunny: { avatar: 11, breed: 'Toy Poodle' },
} as const

export const portraits = Object.entries(dogs).map(([name, dog]) => ({ name, ...dog }))
