-- Watten (concept 4.1, package 5): players with write access count hands at a
-- shared Watten table. The running Partie lives in currentTable.watten, so
-- writers may change that key like roundHistory. Rules (settings.watten),
-- players, payments and closing the table stay with the owner.
--
-- The deployed function differs slightly from its original migration file
-- (error code PT409), so the live definition is read and only the list of
-- keys writers may change is extended. Grants stay as they are.
do $$
declare
  def text;
  old_keys constant text :=
    'array[''roundHistory'',''dealerId'',''placedLegerPlayerIds'',''turboRamschEnabled'']';
  new_keys constant text :=
    'array[''roundHistory'',''dealerId'',''placedLegerPlayerIds'',''turboRamschEnabled'',''watten'']';
begin
  def := pg_get_functiondef(
    'private.sk_live_command_before_invitations(text,uuid,jsonb,bigint,text)'::regprocedure
  );
  if position(new_keys in def) > 0 then
    return; -- already applied
  end if;
  if (length(def) - length(replace(def, old_keys, ''))) / length(old_keys) <> 2 then
    raise exception 'sk_live_command_before_invitations: unexpected definition, not changed';
  end if;
  execute replace(def, old_keys, new_keys);
end
$$;
