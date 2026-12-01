-- The same new mail: ai_gen puts it in English and drafts a reply in the customer's own language.
-- A person reads the draft before anything is sent.
SELECT ai_gen(concat('Translate this customer message about an industrial pump into English. Reply with the translation only. Message: ', :mail)) AS english,
       ai_gen(concat('You answer customers of Fjällström Pumps. Write a short reply to the message below, in the same language the message is written in. ',
                     'Thank the customer, say we are checking this pump against its production records, and that a service engineer will be in touch within one working day. ',
                     'Do not name a cause and do not promise a replacement. At most three sentences, no greeting line, no signature. Message: ', :mail)) AS reply
