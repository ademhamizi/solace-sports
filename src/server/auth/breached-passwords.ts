// Passwords of 8+ characters that top public breach corpora, plus words tied to this store.
// FR-SYS-03 asks for a breached-password check instead of composition rules.
const list = `
12345678 123456789 1234567890 12345678910 11111111 00000000 88888888 87654321
123123123 1234512345 11223344 12341234 147258369 987654321 123qweasd
password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword
qwertyuiop qwerty123 qwerty12 qwertyui 1q2w3e4r 1q2w3e4r5t 1qaz2wsx zaq12wsx asdfghjkl
iloveyou iloveyou1 sunshine princess whatever trustno1 letmein1 letmein123 welcome1
welcome123 abc12345 abcd1234 abcdefgh superman starwars computer internet michael1
jennifer charlie1 shadow123 dragon123 master123 monkey123 football football1 baseball
basketball soccer123 jordan23 liverpool chelsea1 arsenal1 barcelona realmadrid
manchester volleyball swimming running1 tennis123 hockey123 lebanon1 lebanon123
beirut123 solace solace123 solacesports sports123 changeme changeme123 admin123
administrator secret123 qazwsxedc access14 batman123 pokemon1 freedom1 mustang1
`;

export const breachedPasswords = new Set(list.split(/\s+/).filter(Boolean));
