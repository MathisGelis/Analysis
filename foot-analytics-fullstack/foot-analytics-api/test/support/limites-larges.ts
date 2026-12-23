// A importer EN PREMIER : les limites de debit sont lues au chargement du module. Pour les suites qui ouvrent beaucoup de liens.
process.env.LIMITE_CONNEXIONS_MINUTE = "1000";
