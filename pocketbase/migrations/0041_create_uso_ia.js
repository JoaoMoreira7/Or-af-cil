/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('uso_ia')
      return
    } catch (_) {}

    const col = new Collection({
      name: 'uso_ia',
      type: 'base',
      // O cliente pode ver o próprio consumo; somente o servidor grava.
      listRule: "@request.auth.id != '' && (user_id = @request.auth.id || @request.auth.admin = true)",
      viewRule: "@request.auth.id != '' && (user_id = @request.auth.id || @request.auth.admin = true)",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'user_id',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'mes', type: 'text', required: true },
        { name: 'chamadas', type: 'number', required: false, min: 0, onlyInt: true },
        { name: 'ultimo_recurso', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_uso_ia_user_mes ON uso_ia (user_id, mes)'],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('uso_ia'))
    } catch (_) {}
  },
)
