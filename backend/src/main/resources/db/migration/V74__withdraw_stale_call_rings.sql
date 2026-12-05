-- « 📞 … t'appelle » left in the bell by calls that stopped ringing before such entries were
-- withdrawn with their call (push/PushNotifier#onCallChanged): gone once and for all. Only the
-- ringing ones (/messages?call=<id>) of calls no longer ringing; « Appel manqué » (/messages?m=<id>)
-- and every other entry stay.
delete from notification n
where n.tag = 'call'
  and n.url like '/messages?call=%'
  and not exists (
    select 1 from message m
    where m.call_state = 'ringing'
      and n.url = '/messages?call=' || m.id
  );
