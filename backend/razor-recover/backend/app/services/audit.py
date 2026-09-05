import json

from app.models.audit_log import AuditLog


def log_action(
    db,
    case_id,
    actor,
    action,
    reason=None,
    metadata=None
):

    log = AuditLog(
        case_id=case_id,
        actor=actor,
        action=action,
        reason=reason,
        metadata_json=json.dumps(
            metadata or {}
        )
    )

    db.add(log)

    db.commit()

    db.refresh(log)

    return log