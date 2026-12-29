A wishlist belongs to one user and holds any number of products. I use two tables: `wishlists`, and `wishlist_items` between it and `products`. An item goes when its wishlist or its product is deleted.

```json
{
  "version": 1,
  "ops": [
    {
      "op": "table.add",
      "table": {
        "id": "new_wishlists",
        "name": "wishlists",
        "comment": "Products a user wants to remember",
        "columns": [
          {
            "id": "new_wishlists_id",
            "name": "id",
            "type": {
              "name": "char",
              "params": [
                36
              ],
              "array_dims": 0
            },
            "primary_key": true
          },
          {
            "id": "new_wishlists_user_id",
            "name": "user_id",
            "type": {
              "name": "char",
              "params": [
                36
              ],
              "array_dims": 0
            }
          },
          {
            "id": "new_wishlists_name",
            "name": "name",
            "type": {
              "name": "varchar",
              "params": [
                120
              ],
              "array_dims": 0
            },
            "default": {
              "kind": "string",
              "value": "My wishlist"
            }
          }
        ]
      }
    },
    {
      "op": "table.add",
      "table": {
        "id": "new_wishlist_items",
        "name": "wishlist_items",
        "columns": [
          {
            "id": "new_wishlist_items_wishlist_id",
            "name": "wishlist_id",
            "type": {
              "name": "char",
              "params": [
                36
              ],
              "array_dims": 0
            }
          },
          {
            "id": "new_wishlist_items_product_id",
            "name": "product_id",
            "type": {
              "name": "char",
              "params": [
                36
              ],
              "array_dims": 0
            }
          },
          {
            "id": "new_wishlist_items_added_at",
            "name": "added_at",
            "type": {
              "name": "datetime",
              "params": [],
              "array_dims": 0
            },
            "default": {
              "kind": "expression",
              "value": "CURRENT_TIMESTAMP"
            }
          }
        ],
        "indexes": [
          {
            "id": "new_wishlist_items_key",
            "name": null,
            "kind": "primary",
            "method": null,
            "parts": [
              {
                "column_id": "new_wishlist_items_wishlist_id",
                "order": "asc"
              },
              {
                "column_id": "new_wishlist_items_product_id",
                "order": "asc"
              }
            ],
            "comment": ""
          }
        ]
      }
    },
    {
      "op": "relationship.add",
      "relationship": {
        "id": "new_wishlists_to_users",
        "kind": "many_to_one",
        "from": {
          "table_id": "new_wishlists",
          "column_ids": [
            "new_wishlists_user_id"
          ]
        },
        "to": {
          "table_id": "users",
          "column_ids": [
            "users.id"
          ]
        },
        "on_delete": "cascade"
      }
    },
    {
      "op": "relationship.add",
      "relationship": {
        "id": "new_items_to_wishlists",
        "kind": "many_to_one",
        "from": {
          "table_id": "new_wishlist_items",
          "column_ids": [
            "new_wishlist_items_wishlist_id"
          ]
        },
        "to": {
          "table_id": "new_wishlists",
          "column_ids": [
            "new_wishlists_id"
          ]
        },
        "on_delete": "cascade"
      }
    },
    {
      "op": "relationship.add",
      "relationship": {
        "id": "new_items_to_products",
        "kind": "many_to_one",
        "from": {
          "table_id": "new_wishlist_items",
          "column_ids": [
            "new_wishlist_items_product_id"
          ]
        },
        "to": {
          "table_id": "products",
          "column_ids": [
            "products.id"
          ]
        },
        "on_delete": "cascade"
      }
    }
  ]
}
```

The key of `wishlist_items` is both of its foreign keys, so a product is in a wishlist once.
