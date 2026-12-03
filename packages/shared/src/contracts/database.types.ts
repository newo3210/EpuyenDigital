
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "animal_attention_calls": {
                  Row: {
                    "animal_id": string,"area_id": string,"citizen_id": string,"created_at": string,"id": string,"org_id": string,"recorded_by": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  Insert: {
                    "animal_id": string,"area_id": string,"citizen_id": string,"created_at"?: string,"id"?: string,"org_id": string,"recorded_by": string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "animal_id"?: string,"area_id"?: string,"citizen_id"?: string,"created_at"?: string,"id"?: string,"org_id"?: string,"recorded_by"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "animal_attention_calls_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_attention_calls_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_attention_calls_citizen_id_fkey"
      columns: ["citizen_id"]
isOneToOne: false
      referencedRelation: "citizens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_attention_calls_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_attention_calls_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_attention_calls_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"animal_id_counters": {
                  Row: {
                    "last_seq": number,"org_id": string,"year": number
                  }
                  Insert: {
                    "last_seq"?: number,"org_id": string,"year": number
                  }
                  Update: {
                    "last_seq"?: number,"org_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "animal_id_counters_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"animal_infractions": {
                  Row: {
                    "animal_id": string,"area_id": string,"citizen_id": string,"created_at": string,"id": string,"mime_type": string,"org_id": string,"original_filename": string,"recorded_by": string,"storage_path": string
                  }
                  Insert: {
                    "animal_id": string,"area_id": string,"citizen_id": string,"created_at"?: string,"id"?: string,"mime_type": string,"org_id": string,"original_filename": string,"recorded_by": string,"storage_path": string
                  }
                  Update: {
                    "animal_id"?: string,"area_id"?: string,"citizen_id"?: string,"created_at"?: string,"id"?: string,"mime_type"?: string,"org_id"?: string,"original_filename"?: string,"recorded_by"?: string,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "animal_infractions_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_infractions_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_infractions_citizen_id_fkey"
      columns: ["citizen_id"]
isOneToOne: false
      referencedRelation: "citizens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_infractions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_infractions_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"animal_photos": {
                  Row: {
                    "animal_id": string,"area_id": string,"created_at": string,"id": string,"kind": string,"message_id": string | null,"org_id": string,"storage_path": string
                  }
                  Insert: {
                    "animal_id": string,"area_id": string,"created_at"?: string,"id"?: string,"kind": string,"message_id"?: string | null,"org_id": string,"storage_path": string
                  }
                  Update: {
                    "animal_id"?: string,"area_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"message_id"?: string | null,"org_id"?: string,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "animal_photos_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_photos_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "animal_photos_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"animal_rabies_records": {
                  Row: {
                    "animal_id": string,"area_id": string,"citizen_id": string,"created_at": string,"id": string,"mime_type": string,"org_id": string,"original_filename": string,"recorded_by": string,"storage_path": string,"vaccinated_on": string
                  }
                  Insert: {
                    "animal_id": string,"area_id": string,"citizen_id": string,"created_at"?: string,"id"?: string,"mime_type": string,"org_id": string,"original_filename": string,"recorded_by": string,"storage_path": string,"vaccinated_on": string
                  }
                  Update: {
                    "animal_id"?: string,"area_id"?: string,"citizen_id"?: string,"created_at"?: string,"id"?: string,"mime_type"?: string,"org_id"?: string,"original_filename"?: string,"recorded_by"?: string,"storage_path"?: string,"vaccinated_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "animal_rabies_records_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_rabies_records_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_rabies_records_citizen_id_fkey"
      columns: ["citizen_id"]
isOneToOne: false
      referencedRelation: "citizens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_rabies_records_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_rabies_records_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"animals": {
                  Row: {
                    "age_stage": string,"area_id": string,"attention_call_count": number,"breed_color": string,"citizen_id": string,"created_at": string,"deceased_on": string | null,"deceased_recorded_at": string | null,"deceased_recorded_by": string | null,"id": string,"infraction_count": number,"last_rabies_on": string | null,"latitude": number | null,"longitude": number | null,"microchip": string | null,"municipal_id": string,"name": string,"org_id": string,"rabies_status": string,"sex": string,"size": string,"species": string,"status": string,"sterilized": string,"updated_at": string
                  }
                  Insert: {
                    "age_stage": string,"area_id": string,"attention_call_count"?: number,"breed_color": string,"citizen_id": string,"created_at"?: string,"deceased_on"?: string | null,"deceased_recorded_at"?: string | null,"deceased_recorded_by"?: string | null,"id"?: string,"infraction_count"?: number,"last_rabies_on"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"microchip"?: string | null,"municipal_id": string,"name": string,"org_id": string,"rabies_status": string,"sex": string,"size": string,"species": string,"status"?: string,"sterilized": string,"updated_at"?: string
                  }
                  Update: {
                    "age_stage"?: string,"area_id"?: string,"attention_call_count"?: number,"breed_color"?: string,"citizen_id"?: string,"created_at"?: string,"deceased_on"?: string | null,"deceased_recorded_at"?: string | null,"deceased_recorded_by"?: string | null,"id"?: string,"infraction_count"?: number,"last_rabies_on"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"microchip"?: string | null,"municipal_id"?: string,"name"?: string,"org_id"?: string,"rabies_status"?: string,"sex"?: string,"size"?: string,"species"?: string,"status"?: string,"sterilized"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "animals_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "animals_citizen_id_fkey"
      columns: ["citizen_id"]
isOneToOne: false
      referencedRelation: "citizens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animals_deceased_recorded_by_fkey"
      columns: ["deceased_recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animals_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"area_members": {
                  Row: {
                    "area_id": string,"created_at": string,"is_lead": boolean,"user_id": string
                  }
                  Insert: {
                    "area_id": string,"created_at"?: string,"is_lead"?: boolean,"user_id": string
                  }
                  Update: {
                    "area_id"?: string,"created_at"?: string,"is_lead"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "area_members_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "area_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"areas": {
                  Row: {
                    "color": string | null,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"org_id": string,"slug": string,"updated_at": string
                  }
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"org_id": string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"org_id"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "areas_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"bot_config_events": {
                  Row: {
                    "actor_id": string | null,"area_id": string | null,"created_at": string,"details": NonNullable<Json>,"event_type": string,"id": string,"org_id": string
                  }
                  Insert: {
                    "actor_id"?: string | null,"area_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"event_type": string,"id"?: string,"org_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"area_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"event_type"?: string,"id"?: string,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bot_config_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bot_config_events_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "bot_config_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"citizen_areas": {
                  Row: {
                    "area_id": string,"citizen_id": string,"first_seen_at": string,"org_id": string
                  }
                  Insert: {
                    "area_id": string,"citizen_id": string,"first_seen_at"?: string,"org_id": string
                  }
                  Update: {
                    "area_id"?: string,"citizen_id"?: string,"first_seen_at"?: string,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "citizen_areas_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "citizen_areas_citizen_id_fkey"
      columns: ["citizen_id"]
isOneToOne: false
      referencedRelation: "citizens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "citizen_areas_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"citizen_phones": {
                  Row: {
                    "citizen_id": string,"created_at": string,"id": string,"org_id": string,"phone_normalized": string
                  }
                  Insert: {
                    "citizen_id": string,"created_at"?: string,"id"?: string,"org_id": string,"phone_normalized": string
                  }
                  Update: {
                    "citizen_id"?: string,"created_at"?: string,"id"?: string,"org_id"?: string,"phone_normalized"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "citizen_phones_citizen_id_fkey"
      columns: ["citizen_id"]
isOneToOne: false
      referencedRelation: "citizens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "citizen_phones_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"citizens": {
                  Row: {
                    "address_line": string | null,"created_at": string,"document_id": string | null,"full_name": string | null,"id": string,"latitude": number | null,"longitude": number | null,"neighborhood": string | null,"org_id": string,"privacy_consent_at": string | null,"privacy_notice_version": string | null,"updated_at": string
                  }
                  Insert: {
                    "address_line"?: string | null,"created_at"?: string,"document_id"?: string | null,"full_name"?: string | null,"id"?: string,"latitude"?: number | null,"longitude"?: number | null,"neighborhood"?: string | null,"org_id": string,"privacy_consent_at"?: string | null,"privacy_notice_version"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address_line"?: string | null,"created_at"?: string,"document_id"?: string | null,"full_name"?: string | null,"id"?: string,"latitude"?: number | null,"longitude"?: number | null,"neighborhood"?: string | null,"org_id"?: string,"privacy_consent_at"?: string | null,"privacy_notice_version"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "citizens_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"error_logs": {
                  Row: {
                    "created_at": string,"details": NonNullable<Json>,"id": string,"level": Database["public"]['Enums']["error_level"],"message": string,"org_id": string | null,"origin": string,"resolved_at": string | null,"resolved_by": string | null,"source": string,"status": Database["public"]['Enums']["error_status"],"trace_id": string,"user_id": string | null
                  }
                  Insert: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"level": Database["public"]['Enums']["error_level"],"message": string,"org_id"?: string | null,"origin"?: string,"resolved_at"?: string | null,"resolved_by"?: string | null,"source": string,"status"?: Database["public"]['Enums']["error_status"],"trace_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"level"?: Database["public"]['Enums']["error_level"],"message"?: string,"org_id"?: string | null,"origin"?: string,"resolved_at"?: string | null,"resolved_by"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["error_status"],"trace_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "error_logs_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "error_logs_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "area_id": string | null,"attempts": number,"available_at": string,"created_at": string,"error": string | null,"id": string,"job_type": string,"locked_at": string | null,"max_attempts": number,"org_id": string | null,"payload": NonNullable<Json>,"status": string,"updated_at": string
                  }
                  Insert: {
                    "area_id"?: string | null,"attempts"?: number,"available_at"?: string,"created_at"?: string,"error"?: string | null,"id"?: string,"job_type": string,"locked_at"?: string | null,"max_attempts"?: number,"org_id"?: string | null,"payload": NonNullable<Json>,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "area_id"?: string | null,"attempts"?: number,"available_at"?: string,"created_at"?: string,"error"?: string | null,"id"?: string,"job_type"?: string,"locked_at"?: string | null,"max_attempts"?: number,"org_id"?: string | null,"payload"?: NonNullable<Json>,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "jobs_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "area_id": string,"body": string | null,"created_at": string,"delivery_status": string | null,"direction": string,"error_code": string | null,"external_id": string,"id": string,"kind": string,"latitude": number | null,"line_id": string,"longitude": number | null,"media_mime": string | null,"media_url": string | null,"org_id": string,"origin": string,"phone_normalized": string,"push_name": string | null,"raw": Json | null,"storage_path": string | null
                  }
                  Insert: {
                    "area_id": string,"body"?: string | null,"created_at"?: string,"delivery_status"?: string | null,"direction": string,"error_code"?: string | null,"external_id": string,"id"?: string,"kind": string,"latitude"?: number | null,"line_id": string,"longitude"?: number | null,"media_mime"?: string | null,"media_url"?: string | null,"org_id": string,"origin": string,"phone_normalized": string,"push_name"?: string | null,"raw"?: Json | null,"storage_path"?: string | null
                  }
                  Update: {
                    "area_id"?: string,"body"?: string | null,"created_at"?: string,"delivery_status"?: string | null,"direction"?: string,"error_code"?: string | null,"external_id"?: string,"id"?: string,"kind"?: string,"latitude"?: number | null,"line_id"?: string,"longitude"?: number | null,"media_mime"?: string | null,"media_url"?: string | null,"org_id"?: string,"origin"?: string,"phone_normalized"?: string,"push_name"?: string | null,"raw"?: Json | null,"storage_path"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "messages_line_id_fkey"
      columns: ["line_id"]
isOneToOne: false
      referencedRelation: "whatsapp_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"neighborhood_codes": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"neighborhood_normalized": string,"org_id": string
                  }
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"neighborhood_normalized": string,"org_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"neighborhood_normalized"?: string,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "neighborhood_codes_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"org_settings": {
                  Row: {
                    "allowlist_phones": (string)[],"created_at": string,"org_id": string,"privacy_notice_version": string,"registration_session_ttl_hours": number,"send_mode": string,"updated_at": string,"updated_by": string | null
                  }
                  Insert: {
                    "allowlist_phones"?: (string)[],"created_at"?: string,"org_id": string,"privacy_notice_version"?: string,"registration_session_ttl_hours"?: number,"send_mode"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "allowlist_phones"?: (string)[],"created_at"?: string,"org_id"?: string,"privacy_notice_version"?: string,"registration_session_ttl_hours"?: number,"send_mode"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_settings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string,"timezone": string,"updated_at": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"full_name": string,"id": string,"is_active": boolean,"org_id": string,"role": Database["public"]['Enums']["user_role"],"updated_at": string,"username": string
                  }
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"full_name": string,"id": string,"is_active"?: boolean,"org_id": string,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string,"username": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"org_id"?: string,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"registration_sessions": {
                  Row: {
                    "area_id": string,"created_at": string,"expires_at": string,"id": string,"line_id": string,"lock_version": number,"org_id": string,"payload": NonNullable<Json>,"phone_normalized": string,"processing_owner": string | null,"processing_until": string | null,"step": string,"updated_at": string
                  }
                  Insert: {
                    "area_id": string,"created_at"?: string,"expires_at"?: string,"id"?: string,"line_id": string,"lock_version"?: number,"org_id": string,"payload"?: NonNullable<Json>,"phone_normalized": string,"processing_owner"?: string | null,"processing_until"?: string | null,"step": string,"updated_at"?: string
                  }
                  Update: {
                    "area_id"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"line_id"?: string,"lock_version"?: number,"org_id"?: string,"payload"?: NonNullable<Json>,"phone_normalized"?: string,"processing_owner"?: string | null,"processing_until"?: string | null,"step"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registration_sessions_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "registration_sessions_line_id_fkey"
      columns: ["line_id"]
isOneToOne: false
      referencedRelation: "whatsapp_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registration_sessions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_line_secrets": {
                  Row: {
                    "api_key_ciphertext": string | null,"created_at": string,"line_id": string,"previous_secret_expires_at": string | null,"previous_secret_hash": string | null,"updated_at": string,"webhook_secret_hash": string | null
                  }
                  Insert: {
                    "api_key_ciphertext"?: string | null,"created_at"?: string,"line_id": string,"previous_secret_expires_at"?: string | null,"previous_secret_hash"?: string | null,"updated_at"?: string,"webhook_secret_hash"?: string | null
                  }
                  Update: {
                    "api_key_ciphertext"?: string | null,"created_at"?: string,"line_id"?: string,"previous_secret_expires_at"?: string | null,"previous_secret_hash"?: string | null,"updated_at"?: string,"webhook_secret_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_line_secrets_line_id_fkey"
      columns: ["line_id"]
isOneToOne: true
      referencedRelation: "whatsapp_lines"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_lines": {
                  Row: {
                    "area_id": string,"connection_checked_at": string | null,"connection_state": string,"created_at": string,"display_phone": string,"evolution_base_url": string | null,"evolution_instance": string,"id": string,"last_webhook_at": string | null,"last_webhook_rejected_at": string | null,"last_webhook_rejected_code": string | null,"name": string,"org_id": string,"status": string,"updated_at": string
                  }
                  Insert: {
                    "area_id": string,"connection_checked_at"?: string | null,"connection_state"?: string,"created_at"?: string,"display_phone": string,"evolution_base_url"?: string | null,"evolution_instance": string,"id"?: string,"last_webhook_at"?: string | null,"last_webhook_rejected_at"?: string | null,"last_webhook_rejected_code"?: string | null,"name": string,"org_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "area_id"?: string,"connection_checked_at"?: string | null,"connection_state"?: string,"created_at"?: string,"display_phone"?: string,"evolution_base_url"?: string | null,"evolution_instance"?: string,"id"?: string,"last_webhook_at"?: string | null,"last_webhook_rejected_at"?: string | null,"last_webhook_rejected_code"?: string | null,"name"?: string,"org_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_lines_area_org_fkey"
      columns: ["area_id","org_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "whatsapp_lines_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"worker_heartbeats": {
                  Row: {
                    "last_seen_at": string,"org_id": string,"started_at": string,"version": string,"worker_id": string
                  }
                  Insert: {
                    "last_seen_at"?: string,"org_id": string,"started_at"?: string,"version"?: string,"worker_id": string
                  }
                  Update: {
                    "last_seen_at"?: string,"org_id"?: string,"started_at"?: string,"version"?: string,"worker_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "worker_heartbeats_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "area_bot_health":
{ Args: { "p_area_id": string }; Returns: Json
                           },
"claim_next_job":
{ Args: Record<PropertyKey, never>; Returns: {
              "attempts": number,"id": string,"max_attempts": number,"payload": Json
            }[]
                           },
"claim_session_processing":
{ Args: { "p_line_id": string,"p_owner": string,"p_phone": string,"p_ttl_seconds"?: number }; Returns: {
              "area_id": string,
"created_at": string,
"expires_at": string,
"id": string,
"line_id": string,
"lock_version": number,
"org_id": string,
"payload": NonNullable<Json>,
"phone_normalized": string,
"processing_owner": string | null,
"processing_until": string | null,
"step": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "registration_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_animal_registration":
{ Args: { "p_age_stage": string,"p_area_id": string,"p_breed_color": string,"p_citizen_id": string,"p_latitude"?: number,"p_longitude"?: number,"p_microchip"?: string,"p_name": string,"p_neighborhood"?: string,"p_org_id": string,"p_rabies_status": string,"p_sex": string,"p_size": string,"p_species": string,"p_sterilized": string }; Returns: {
              "animal_id": string,"municipal_id": string
            }[]
                           },
"consume_previous_secret":
{ Args: { "p_line_id": string }; Returns: undefined
                           },
"current_area_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"current_org_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_user_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"fail_job_final":
{ Args: { "p_error": string,"p_job_id": string }; Returns: undefined
                           },
"finalize_registration_completion":
{ Args: { "p_citizen_id": string,"p_payload": Json,"p_photos"?: Json,"p_session_id": string }; Returns: {
              "already_done": boolean,"animal_id": string,"municipal_id": string
            }[]
                           },
"insert_client_error_report":
{ Args: { "p_details": Json,"p_limit": number,"p_message": string,"p_org_id": string,"p_trace_id": string,"p_user_id": string,"p_window_seconds": number }; Returns: string
                           },
"is_area_lead":
{ Args: { "p_area_id": string }; Returns: boolean
                           },
"is_area_member":
{ Args: { "p_area_id": string }; Returns: boolean
                           },
"list_area_threads":
{ Args: { "p_area_id": string,"p_limit"?: number,"p_offset"?: number }; Returns: {
              "citizen_name": string,"last_delivery_status": string,"last_message_at": string,"last_message_body": string,"last_message_direction": string,"last_message_kind": string,"last_message_origin": string,"line_id": string,"open_step": string,"phone_normalized": string,"push_name": string
            }[]
                           },
"lock_area_animal":
{ Args: { "p_animal_id": string }; Returns: {
              "age_stage": string,
"area_id": string,
"attention_call_count": number,
"breed_color": string,
"citizen_id": string,
"created_at": string,
"deceased_on": string | null,
"deceased_recorded_at": string | null,
"deceased_recorded_by": string | null,
"id": string,
"infraction_count": number,
"last_rabies_on": string | null,
"latitude": number | null,
"longitude": number | null,
"microchip": string | null,
"municipal_id": string,
"name": string,
"org_id": string,
"rabies_status": string,
"sex": string,
"size": string,
"species": string,
"status": string,
"sterilized": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "animals"
        isOneToOne: true
        isSetofReturn: false
      } },
"lock_registration_session":
{ Args: { "p_line_id": string,"p_phone": string }; Returns: {
              "area_id": string,
"created_at": string,
"expires_at": string,
"id": string,
"line_id": string,
"lock_version": number,
"org_id": string,
"payload": NonNullable<Json>,
"phone_normalized": string,
"processing_owner": string | null,
"processing_until": string | null,
"step": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "registration_sessions"
        isOneToOne: false
        isSetofReturn: true
      } },
"mark_animal_deceased":
{ Args: { "p_animal_id": string,"p_deceased_on": string,"p_expected_status": string }; Returns: undefined
                           },
"mark_session_completion":
{ Args: { "p_animal_id": string,"p_municipal_id": string,"p_payload"?: Json,"p_session_id": string }; Returns: {
              "already_done": boolean,"animal_id": string,"municipal_id": string
            }[]
                           },
"org_today":
{ Args: { "p_org_id": string }; Returns: string
                           },
"purge_error_logs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"record_animal_attention_call":
{ Args: { "p_animal_id": string }; Returns: string
                           },
"record_animal_infraction":
{ Args: { "p_animal_id": string,"p_mime_type": string,"p_original_filename": string,"p_storage_path": string }; Returns: string
                           },
"record_animal_rabies":
{ Args: { "p_animal_id": string,"p_mime_type": string,"p_original_filename": string,"p_storage_path": string,"p_vaccinated_on": string }; Returns: string
                           },
"record_line_connection_state":
{ Args: { "p_line_id": string,"p_state": string }; Returns: undefined
                           },
"record_worker_heartbeat":
{ Args: { "p_org_id": string,"p_version": string,"p_worker_id": string }; Returns: undefined
                           },
"release_session_processing":
{ Args: { "p_line_id": string,"p_owner": string,"p_phone": string }; Returns: undefined
                           },
"reset_registration_session":
{ Args: { "p_expected_step": string,"p_session_id": string }; Returns: undefined
                           },
"retry_failed_job":
{ Args: { "p_job_id": string }; Returns: undefined
                           },
"rotate_line_webhook_secret":
{ Args: { "p_line_id": string }; Returns: string
                           },
"set_bot_send_mode":
{ Args: { "p_expected_updated_at": string,"p_send_mode": string }; Returns: string
                           },
"stamp_webhook":
{ Args: { "p_accepted": boolean,"p_code": string,"p_line_id": string }; Returns: boolean
                           },
"upsert_registration_session":
{ Args: { "p_expires_at": string,"p_id": string,"p_line_id": string,"p_org_id": string,"p_payload": Json,"p_phone": string,"p_step": string }; Returns: {
              "area_id": string,
"created_at": string,
"expires_at": string,
"id": string,
"line_id": string,
"lock_version": number,
"org_id": string,
"payload": NonNullable<Json>,
"phone_normalized": string,
"processing_owner": string | null,
"processing_until": string | null,
"step": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "registration_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"void_animal_attention_call":
{ Args: { "p_call_id": string,"p_reason": string }; Returns: undefined
                           }
          }
          Enums: {
            "error_level": "error"|"warn"|"info","error_status": "open"|"acknowledged"|"resolved","user_role": "admin"|"area_lead"|"operator"|"support"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "error_level": ["error", "warn", "info"],"error_status": ["open", "acknowledged", "resolved"],"user_role": ["admin", "area_lead", "operator", "support"]
          }
        }
} as const
