import type { Operation } from '@urql/core';

/** 操作名（报错、计时、风暴报警按它归类） */
export function operationName(operation: Operation): string {
  for (const definition of operation.query.definitions) {
    if (definition.kind === 'OperationDefinition' && definition.name) return definition.name.value;
  }
  return 'anonymous';
}
