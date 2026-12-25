
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "artist_follows": {
                  Row: {
                    "artist_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "artist_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "artist_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "artist_follows_artist_id_fkey"
      columns: ["artist_id"]
isOneToOne: false
      referencedRelation: "artists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "artist_follows_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"artist_genres": {
                  Row: {
                    "artist_id": string,"genre_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "artist_id": string,"genre_id": string
                  }
                  Update: {
                    "artist_id"?: string,"genre_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "artist_genres_artist_id_fkey"
      columns: ["artist_id"]
isOneToOne: false
      referencedRelation: "artists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "artist_genres_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    }
                  ]
                },"artist_lookups": {
                  Row: {
                    "checked_at": string,"genre": string | null,"name_key": string,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string,"genre"?: string | null,"name_key": string,"source"?: string
                  }
                  Update: {
                    "checked_at"?: string,"genre"?: string | null,"name_key"?: string,"source"?: string
                  }
                  Relationships: [
                    
                  ]
                },"artists": {
                  Row: {
                    "bio": string | null,"created_at": string,"id": string,"image_path": string | null,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string | null,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "bio"?: string | null,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"event_artists": {
                  Row: {
                    "artist_id": string,"billing_order": number,"event_id": string,"set_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "artist_id": string,"billing_order"?: number,"event_id": string,"set_time"?: string | null
                  }
                  Update: {
                    "artist_id"?: string,"billing_order"?: number,"event_id"?: string,"set_time"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_artists_artist_id_fkey"
      columns: ["artist_id"]
isOneToOne: false
      referencedRelation: "artists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_artists_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_genres": {
                  Row: {
                    "event_id": string,"genre_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"genre_id": string
                  }
                  Update: {
                    "event_id"?: string,"genre_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_genres_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_genres_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "created_at": string,"description": string | null,"doors_at": string | null,"ends_at": string | null,"flyer_path": string | null,"flyer_source_url": string | null,"id": string,"is_free": boolean,"price_max": number | null,"price_min": number | null,"source": Database["public"]['Enums']["event_source"],"source_key": string | null,"source_url": string | null,"starts_at": string,"status": Database["public"]['Enums']["event_status"],"submitted_by": string | null,"ticket_url": string | null,"title": string,"updated_at": string,"venue_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"doors_at"?: string | null,"ends_at"?: string | null,"flyer_path"?: string | null,"flyer_source_url"?: string | null,"id"?: string,"is_free"?: boolean,"price_max"?: number | null,"price_min"?: number | null,"source": Database["public"]['Enums']["event_source"],"source_key"?: string | null,"source_url"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["event_status"],"submitted_by"?: string | null,"ticket_url"?: string | null,"title": string,"updated_at"?: string,"venue_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"doors_at"?: string | null,"ends_at"?: string | null,"flyer_path"?: string | null,"flyer_source_url"?: string | null,"id"?: string,"is_free"?: boolean,"price_max"?: number | null,"price_min"?: number | null,"source"?: Database["public"]['Enums']["event_source"],"source_key"?: string | null,"source_url"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["event_status"],"submitted_by"?: string | null,"ticket_url"?: string | null,"title"?: string,"updated_at"?: string,"venue_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"genres": {
                  Row: {
                    "id": string,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"slug": string
                  }
                  Update: {
                    "id"?: string,"name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profile_genres": {
                  Row: {
                    "created_at": string,"genre_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"genre_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"genre_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_genres_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_genres_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string | null,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string | null,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"id": string,"last_seen_at": string,"platform": Database["public"]['Enums']["push_platform"],"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_seen_at"?: string,"platform": Database["public"]['Enums']["push_platform"],"token": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_seen_at"?: string,"platform"?: Database["public"]['Enums']["push_platform"],"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saves": {
                  Row: {
                    "created_at": string,"event_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saves_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saves_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"scrape_runs": {
                  Row: {
                    "cancelled": number,"error": string | null,"finished_at": string | null,"found": number,"id": number,"inserted": number,"scraper": string,"started_at": string,"updated": number,"venue_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled"?: number,"error"?: string | null,"finished_at"?: string | null,"found"?: number,"id"?: never,"inserted"?: number,"scraper": string,"started_at"?: string,"updated"?: number,"venue_id"?: string | null
                  }
                  Update: {
                    "cancelled"?: number,"error"?: string | null,"finished_at"?: string | null,"found"?: number,"id"?: never,"inserted"?: number,"scraper"?: string,"started_at"?: string,"updated"?: number,"venue_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "scrape_runs_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"submissions": {
                  Row: {
                    "created_at": string,"description": string | null,"doors_at": string | null,"event_id": string | null,"flyer_path": string | null,"id": string,"is_free": boolean,"lineup": (string)[],"price_max": number | null,"price_min": number | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"starts_at": string,"status": Database["public"]['Enums']["submission_status"],"ticket_url": string | null,"title": string,"updated_at": string,"user_id": string,"venue_address": string | null,"venue_id": string | null,"venue_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"doors_at"?: string | null,"event_id"?: string | null,"flyer_path"?: string | null,"id"?: string,"is_free"?: boolean,"lineup"?: (string)[],"price_max"?: number | null,"price_min"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["submission_status"],"ticket_url"?: string | null,"title": string,"updated_at"?: string,"user_id": string,"venue_address"?: string | null,"venue_id"?: string | null,"venue_name"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"doors_at"?: string | null,"event_id"?: string | null,"flyer_path"?: string | null,"id"?: string,"is_free"?: boolean,"lineup"?: (string)[],"price_max"?: number | null,"price_min"?: number | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["submission_status"],"ticket_url"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string,"venue_address"?: string | null,"venue_id"?: string | null,"venue_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "submissions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"venue_follows": {
                  Row: {
                    "created_at": string,"user_id": string,"venue_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string,"venue_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string,"venue_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venue_follows_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venue_follows_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"venues": {
                  Row: {
                    "address": string | null,"created_at": string,"description": string | null,"id": string,"image_path": string | null,"latitude": number | null,"longitude": number | null,"name": string,"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"name": string,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"name"?: string,"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "ingest_cancel_missing":
{ Args: { "p_now"?: string,"p_seen_keys": (string)[],"p_venue_id": string }; Returns: number
                           },
"ingest_upsert_show":
{ Args: { "p_show": Json,"p_venue_id": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            "event_source": "scraper"|"submission"|"admin","event_status": "published"|"hidden"|"cancelled","push_platform": "android"|"ios","submission_status": "pending"|"approved"|"rejected"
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
  "public": {
          Enums: {
            "event_source": ["scraper", "submission", "admin"],"event_status": ["published", "hidden", "cancelled"],"push_platform": ["android", "ios"],"submission_status": ["pending", "approved", "rejected"]
          }
        }
} as const
