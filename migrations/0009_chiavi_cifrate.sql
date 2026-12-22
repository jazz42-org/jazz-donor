-- Le chiavi della rubrica di JazzAsso e di OpenCorporates ora si salvano cifrate (come i connettori).
-- Quelle scritte in chiaro dalle versioni di prova si tolgono: vanno incollate di nuovo nelle impostazioni.
UPDATE organizzazioni SET rubrica_chiave = NULL WHERE rubrica_chiave IS NOT NULL AND rubrica_chiave NOT LIKE 'v1.%';
UPDATE organizzazioni SET chiave_opencorporates = NULL WHERE chiave_opencorporates IS NOT NULL AND chiave_opencorporates NOT LIKE 'v1.%';
